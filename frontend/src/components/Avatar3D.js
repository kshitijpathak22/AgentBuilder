import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// 3D counterpart, framed from the chest up, for the Avaturn models in /assets/3d.
// - Until `active` (the user has started voice) it is a still image: the idle pose at its first frame.
// - Once active, the model's own idle animation loops, it blinks, and its head and eyes stay turned to
//   the camera.
// - The mouth follows the sound: getLipShape() returns the viseme heard right now (services/lipSync.js).

const VISEMES = [
  'viseme_PP', 'viseme_FF', 'viseme_TH', 'viseme_DD', 'viseme_kk', 'viseme_CH', 'viseme_SS',
  'viseme_nn', 'viseme_RR', 'viseme_aa', 'viseme_E', 'viseme_I', 'viseme_O', 'viseme_U',
];
const MOUTH_SMOOTHING = 18; // per second: the mouth reaches a new shape in about 50 ms
const LOOK_BONES = [['Neck', 0.35], ['Head', 0.6], ['LeftEye', 0.9], ['RightEye', 0.9]];
const FRAME_HALF_HEIGHT = 0.38; // metres: from above the hair to mid-chest
const FRAME_HALF_WIDTH = 0.34;
const FRAME_BELOW_HEAD_BONE = 0.14; // the frame centre sits this far below the head joint

export default function Avatar3D({ modelUrl, background, active, getLipShape, onError }) {
  const mountRef = useRef(null);
  const activeRef = useRef(active);
  const lipRef = useRef(getLipShape);
  const errorRef = useRef(onError);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    activeRef.current = active;
    lipRef.current = getLipShape;
    errorRef.current = onError;
  }, [active, getLipShape, onError]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !modelUrl) return undefined;
    let disposed = false;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (err) {
      errorRef.current?.(err); // no WebGL: the session page shows the video avatar instead
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(1, 2, 3);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffe8d0, 0.6);
    fill.position.set(-2, 1, 2);
    scene.add(fill);
    const camera = new THREE.PerspectiveCamera(22, 1, 0.05, 50);
    const clock = new THREE.Clock();

    let mixer = null;
    let mouthMeshes = [];
    let blinkMeshes = [];
    let look = [];
    let frameCenter = null;
    let needsRender = true;
    let wasActive = null;
    let nextBlink = 2;
    let blinkStart = -1;
    const mouth = Object.fromEntries(VISEMES.map((v) => [v, 0]));

    const fit = () => {
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      if (frameCenter) {
        const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const distance = Math.max(FRAME_HALF_HEIGHT / tanHalf, FRAME_HALF_WIDTH / (tanHalf * camera.aspect));
        camera.position.set(frameCenter.x, frameCenter.y, frameCenter.z + distance);
        camera.lookAt(frameCenter);
      }
      camera.updateProjectionMatrix();
      needsRender = true;
    };
    const resizeObserver = new ResizeObserver(fit);
    resizeObserver.observe(mount);

    const setMorph = (meshes, name, value) => {
      meshes.forEach((mesh) => {
        const index = mesh.morphTargetDictionary[name];
        if (index !== undefined) mesh.morphTargetInfluences[index] = value;
      });
    };

    // Turn neck, head and eyes part of the way towards the camera, on top of the idle animation.
    const identity = new THREE.Quaternion();
    const boneQ = new THREE.Quaternion();
    const parentQ = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    const partial = new THREE.Quaternion();
    const facing = new THREE.Vector3();
    const toCamera = new THREE.Vector3();
    const faceCamera = () => {
      look.forEach(({ bone, amount, forward }) => {
        bone.getWorldQuaternion(boneQ);
        facing.copy(forward).applyQuaternion(boneQ);
        bone.getWorldPosition(toCamera);
        toCamera.subVectors(camera.position, toCamera).normalize();
        turn.setFromUnitVectors(facing, toCamera);
        partial.copy(identity).slerp(turn, amount);
        bone.parent.getWorldQuaternion(parentQ).invert();
        bone.quaternion.copy(parentQ.multiply(partial.multiply(boneQ)));
        bone.updateMatrixWorld(true);
      });
    };

    new GLTFLoader().load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        scene.add(model);
        model.traverse((node) => {
          if (node.isMesh) node.frustumCulled = false; // skinned meshes can be culled by their bind-pose bounds
          if (node.morphTargetDictionary) {
            if ('viseme_aa' in node.morphTargetDictionary) mouthMeshes.push(node);
            if ('eyeBlinkLeft' in node.morphTargetDictionary) blinkMeshes.push(node);
          }
        });

        // The model faces +Z (the camera) in its rest pose: remember each bone's forward direction there.
        model.updateMatrixWorld(true);
        look = LOOK_BONES.map(([name, amount]) => {
          const bone = model.getObjectByName(name);
          if (!bone) return null;
          const inverse = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
          return { bone, amount, forward: new THREE.Vector3(0, 0, 1).applyQuaternion(inverse) };
        }).filter(Boolean);

        const clip = gltf.animations[0];
        if (clip) {
          // The clip also sets some face shapes every frame; blinking and the mouth are driven here instead.
          clip.tracks = clip.tracks.filter((track) => !track.name.endsWith('.morphTargetInfluences'));
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(clip).play();
          mixer.setTime(0);
        }
        model.updateMatrixWorld(true);
        const head = model.getObjectByName('Head');
        const headPosition = head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.6, 0);
        frameCenter = new THREE.Vector3(headPosition.x, headPosition.y - FRAME_BELOW_HEAD_BONE, headPosition.z);
        fit();
        setLoading(false);
      },
      undefined,
      (err) => {
        if (!disposed) errorRef.current?.(err);
      },
    );

    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1);
      const time = clock.elapsedTime;
      if (!frameCenter) return; // still loading
      const isActive = !!activeRef.current;
      if (isActive !== wasActive) {
        wasActive = isActive;
        if (!isActive) {
          VISEMES.forEach((v) => { mouth[v] = 0; });
          blinkStart = -1;
        }
        needsRender = true;
      }
      if (!isActive && !needsRender) return; // a still image needs no redraw

      if (isActive) mixer?.update(dt);
      else mixer?.setTime(0); // the still pose: the idle animation's first frame
      faceCamera();

      const shape = isActive ? lipRef.current?.() : null;
      const k = Math.min(1, dt * MOUTH_SMOOTHING);
      VISEMES.forEach((v) => {
        const target = shape && shape.viseme === v ? shape.weight : 0;
        mouth[v] += (target - mouth[v]) * k;
        setMorph(mouthMeshes, v, mouth[v]);
      });

      let blink = 0;
      if (isActive) {
        if (blinkStart < 0 && time > nextBlink) blinkStart = time;
        if (blinkStart >= 0) {
          const p = (time - blinkStart) / 0.16;
          blink = p < 0.5 ? p * 2 : Math.max(0, 2 - p * 2);
          if (p >= 1) {
            blinkStart = -1;
            nextBlink = time + 2 + Math.random() * 3;
          }
        }
      }
      setMorph(blinkMeshes, 'eyeBlinkLeft', blink);
      setMorph(blinkMeshes, 'eyeBlinkRight', blink);

      renderer.render(scene, camera);
      needsRender = false;
    });

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      scene.traverse((node) => {
        node.geometry?.dispose();
        [].concat(node.material || []).forEach((material) => {
          Object.values(material).forEach((value) => { if (value?.isTexture) value.dispose(); });
          material.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [modelUrl]);

  return (
    <div
      ref={mountRef}
      style={{
        position: 'absolute', inset: 0, borderRadius: 'inherit', overflow: 'hidden',
        background: background ? `url(${background}) center / cover no-repeat` : undefined,
      }}
    >
      {loading && (
        <div role="status" style={{
          position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
          color: '#e2e8f0', fontSize: '14px', background: 'rgba(2, 6, 23, 0.45)',
        }}>
          Loading 3D avatar…
        </div>
      )}
    </div>
  );
}
