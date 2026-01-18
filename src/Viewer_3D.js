import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class Viewer3D {
  constructor(containerUuid, onPinClick) {
    this.container = document.getElementById(containerUuid);
    this.onPinClick = onPinClick;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.model = null;
    this.pins = []; // Array of { id, position: Vector3, element: HTMLElement }
    this.isAddingPin = false;
    this.onPinAdd = null; // Callback when user clicks model in 'add mode'
    this.animationId = null;
  }

  init() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffffff); // White
    // Fog? Maybe lighter fog
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.02);

    // Camera
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    this.camera.position.set(5, 3, 5);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;

    // Lighting
    const ambLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(5, 10, 7);
    this.scene.add(dirLight);

    const backLight = new THREE.DirectionalLight(0x00d4ff, 0.3); // Blue rim light
    backLight.position.set(-5, 0, -5);
    this.scene.add(backLight);

    // Grid
    // const grid = new THREE.GridHelper(50, 50, 0x333333, 0x111111);
    // this.scene.add(grid);

    // Event Listeners
    window.addEventListener('resize', this.onResize.bind(this));
    this.renderer.domElement.addEventListener('click', this.onClick.bind(this));
    this.renderer.domElement.addEventListener('pointermove', this.onMouseMove.bind(this));

    this.animate();
  }

  loadModel(url, mtlUrl = null) {
    this.clearModel();

    // Helper to load OBJ
    const loadObj = (materials = null) => {
      const loader = new OBJLoader();
      if (materials) {
        loader.setMaterials(materials);
      }

      loader.load(
        url,
        (object) => {
          this.model = object;
          this.scene.add(this.model);

          // Traverse to correct materials if needed or fix scaling
          object.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });

          this.centerCamera(this.model);
        },
        (xhr) => {
          // console.log((xhr.loaded / xhr.total * 100) + '% loaded');
        },
        (error) => {
          console.error('An error happened (OBJ)', error);
        }
      );
    };

    if (mtlUrl) {
      const mtlLoader = new MTLLoader();
      mtlLoader.load(mtlUrl, (materials) => {
        materials.preload();
        loadObj(materials);
      }, undefined, (err) => {
        console.error("MTL Load Error", err);
        // Fallback to just OBJ
        loadObj();
      });
    } else {
      loadObj();
    }
  }

  clearModel() {
    if (this.model) {
      this.scene.remove(this.model);
      this.model = null;
    }
    // Also clear pins? No, pins persist if associated with project.
  }

  centerCamera(object) {
    if (!object) return;
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = 5 / maxDim;
    object.scale.set(scale, scale, scale);

    // Re-center after scale
    const box2 = new THREE.Box3().setFromObject(object);
    const center2 = box2.getCenter(new THREE.Vector3());

    object.position.x = -center2.x;
    object.position.y = -center2.y; // Centered vertically
    object.position.z = -center2.z;
  }

  loadSampleBox() {
    // Fallback if no model loaded
    if (this.model) this.scene.remove(this.model);
    const geo = new THREE.BoxGeometry(2, 2, 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x00d4ff });
    this.model = new THREE.Mesh(geo, mat);
    this.model.position.y = 1;
    this.scene.add(this.model);
  }

  startPinning(callback) {
    this.isAddingPin = true;
    this.onPinAdd = callback;
    this.container.style.cursor = 'crosshair';
  }

  stopPinning() {
    this.isAddingPin = false;
    this.onPinAdd = null;
    this.container.style.cursor = 'default';
  }

  addPinVisuals(pinDataList) {
    // Clear existing
    this.pins.forEach(p => p.element.remove());
    this.pins = [];

    pinDataList.forEach(data => {
      const el = document.createElement('div');
      el.className = 'pin-marker';
      // Color status
      if (data.status === 'green') {
        el.classList.add('green');
      } else {
        el.classList.add('red'); // Default
      }

      el.innerHTML = `<span>${data.id}</span>`;
      el.onclick = (e) => {
        e.stopPropagation(); // Don't trigger scene click
        this.onPinClick(data.id);
      };

      this.container.appendChild(el);

      this.pins.push({
        id: data.id,
        position: new THREE.Vector3(data.x, data.y, data.z),
        element: el
      });
    });
  }

  updatePins() {
    if (!this.camera) return;

    this.pins.forEach(pin => {
      const screenPos = pin.position.clone().project(this.camera);

      // Check if visible (in front of camera)
      if (screenPos.z > 1) {
        pin.element.classList.add('hidden-pin');
        return;
      }

      // Always show (Occlusion test removed)
      const occluded = false;

      if (occluded) {
        pin.element.classList.add('hidden-pin');
      } else {
        pin.element.classList.remove('hidden-pin');

        // Convert -1 to 1 clip space to CSS pixels
        const x = (screenPos.x * 0.5 + 0.5) * this.container.clientWidth;
        const y = (-(screenPos.y * 0.5) + 0.5) * this.container.clientHeight;

        pin.element.style.left = `${x}px`;
        pin.element.style.top = `${y}px`;
      }
    });
  }

  onMouseMove(event) {
    // Just updates mouse var
    const rect = this.container.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  onClick(event) {
    if (!this.isAddingPin || !this.model) return;

    const rect = this.container.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const intersects = this.raycaster.intersectObject(this.model, true);

    if (intersects.length > 0) {
      const point = intersects[0].point;
      // Add a slight normal offset so it sits on surface
      // point.add(intersects[0].face.normal.multiplyScalar(0.01));

      if (this.onPinAdd) {
        this.onPinAdd(point);
        this.stopPinning();
      }
    }
  }

  onResize() {
    if (!this.camera || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  animate() {
    this.animationId = requestAnimationFrame(this.animate.bind(this));
    if (this.controls) this.controls.update();
    this.updatePins();
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
