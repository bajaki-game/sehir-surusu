/* Şehir Sürüşü — GLB araç yükleme ve tekerlek kalibrasyon katmanı.
 * GLB yüklenemezse mevcut prosedürel araç ve tekerlekler korunur.
 */
(function (global) {
    'use strict';

    const ASSET = 'https://raw.githubusercontent.com/bajaki-game/sehir-surusu/feature/glb-vehicle-pipeline/assets/vehicles/';

    // Eşleştirmeler GLB dosyalarının gerçek mesh ve node yapısına göre yapıldı.
    // chevrolet_camaro... dosyasının içindeki mesh adları Senna modelini gösteriyor.
    const VEHICLE_MODELS = {
        // Opel Astra J Sedan: kompakt sedan, Kuzey 3.0 için en yakın gövde.
        baslangic: {
            url: ASSET + 'opel_astra_j_sedan.glb', rotationY: Math.PI, autoFit: true,
            wheelNodes: ['default13131', 'default13131.001', 'default13131.002', 'default13131.003'],
            hideNodes: ['default13131', 'default13131.001', 'default13131.002', 'default13131.003'],
            materials: { paint: ['KAPI_3.0', 'KAPI_3.1', 'primary'], glass: ['glass'], stop: ['STOP'], far: ['FAR', 'right front light'], hood: ['hood'] }
        },
        // FSO Polonez MR97: hatchback gövde, Kıvılcım RS.
        kivilcim: {
            url: ASSET + '1997_fso_polonez_mr97_lp%20(1).glb', rotationY: 0, autoFit: true,
            wheelNodes: ['F_wheel.L_39', 'F_wheel.R_43', 'B_wheel.L_26', 'B_wheel.R_29'],
            hideNodes: ['F_wheel.L_39', 'F_wheel.R_43', 'B_wheel.L_26', 'B_wheel.R_29'],
            materials: { paint: ['97_Paint', '97_Body'], glass: ['Glass'], stop: [], far: [], hood: ['Hood_35'] }
        },
        // Dodge Challenger: dört lastik tek bir GLB grubunda; Tyres_Geo gizlenir
        // ve ölçülen lastik merkezlerine oyunun dönen tekerlekleri yerleştirilir.
        boga: {
            url: ASSET + 'dodge_challenger_-_muscle_car_-_low-poly%20(1)%20(1).glb', rotationY: 0, autoFit: true,
            hideNodes: ['Tyres_Geo'],
            manualWheels: [
                [-2.629, 1.074, 4.282], [2.629, 1.074, 4.282],
                [-2.626, 1.051, -4.587], [2.626, 1.051, -4.587]
            ],
            wheelRadius: 1.06,
            materials: { paint: ['Body_Geo', 'Body_Shd'], glass: ['glass', 'window'], stop: ['tail', 'rear light'], far: ['headlight', 'front light'], hood: ['hood'] }
        },
        // Cadillac Escalade: kaynak GLB'de araç uzunluğu X ekseninde.
        // Tekerlek merkezleri iskelet kemiklerinden okunur; kaynak jant/lastikler
        // gizlenir, oyunun dönen ve modifiye edilebilen tekerlekleri kullanılır.
        daghan: {
            url: ASSET + '2003_cadillac_escalade_esv.glb', rotationY: -Math.PI / 2, autoFit: true,
            wheelNodes: ['WheelFR_0', 'WheelFL_14', 'WheelRR_18', 'WheelRL_20'],
            wheelRadius: 0.45, hideMaterials: ['Tire', 'Wheel1'],
            materials: { paint: ['Cadillac'], glass: ['Windows', 'Glassa', 'Windows_inside'], stop: ['Lights1'], far: ['Lights'], hood: ['Hood_7'] }
        },
        // 1993 Mitsubishi Galant: uzun gövdeli sedan, Poyraz GT.
        poyraz: {
            url: ASSET + '1993_mitsubishi_galant.glb', rotationY: 0, autoFit: true,
            wheelNodes: ['wheel_8', 'wheel.001_9', 'wheel.002_10', 'wheel.003_11'],
            hideNodes: ['wheel_8', 'wheel.001_9', 'wheel.002_10', 'wheel.003_11'],
            materials: { paint: ['paint.002'], glass: ['glass.002', 'glass'], stop: [], far: [], hood: ['hood'] }
        },
        // Dosya adı Camaro dese de mesh/material isimleri McLaren Senna gövdesine ait.
        // Kaynak lastik meshleri gövde ölçeğiyle tutarsız; bu yüzden saklanır ve
        // gövde ölçüsüne göre ayarlanmış oyun tekerlekleri kullanılır.
        kasirga: {
            url: ASSET + 'chevrolet_camaro_car_freee.glb', rotationY: 0, autoFit: true,
            hideNodes: ['polySurface6_tire_0', 'polySurface32_tire_0', 'polySurface34_tire_0', 'polySurface36_tire_0'],
            manualWheels: [
                [-1.30, -0.70, 3.25], [1.30, -0.70, 3.25],
                [-1.30, -0.70, -3.25], [1.30, -0.70, -3.25]
            ],
            wheelRadius: 0.66,
            materials: { paint: ['sennapaintmain'], glass: ['senna_glass', 'glass'], stop: ['taillight'], far: ['headlight'], hood: ['hood'] }
        }
    };

    const states = new Map();
    const loadQueue = [];
    const MAX_CONCURRENT_LOADS = 2;
    let activeLoads = 0;
    let loaderPromise = null;
    let skeletonClonePromise = null;

    function emit(name, detail) {
        try { global.dispatchEvent(new CustomEvent(name, { detail })); } catch (_) {}
    }

    function positive(value) {
        return Number.isFinite(value) && value > 0;
    }

    function stateFor(id) {
        let state = states.get(id);
        if (!state) {
            state = { id, status: 'idle', promise: null, template: null, wheelLayout: null, error: null, instances: new Map(), options: {} };
            states.set(id, state);
        }
        return state;
    }

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.async = true;
            script.crossOrigin = 'anonymous';
            script.onload = resolve;
            script.onerror = () => {
                script.remove();
                reject(new Error('GLTFLoader yüklenemedi: ' + url));
            };
            document.head.appendChild(script);
        });
    }

    async function getLoaderClass() {
        const THREE = global.THREE;
        if (!THREE) throw new Error('Three.js bulunamadı.');
        if (THREE.GLTFLoader) return THREE.GLTFLoader;
        if (loaderPromise) return loaderPromise;

        loaderPromise = (async () => {
            const revision = String(THREE.REVISION || '').match(/^\d+$/);
            if (!revision) throw new Error('Three.js sürümü belirlenemedi.');
            const version = '0.' + revision[0] + '.0';

            for (const base of [
                'https://cdn.jsdelivr.net/npm/three@' + version + '/examples/js/loaders/GLTFLoader.js',
                'https://unpkg.com/three@' + version + '/examples/js/loaders/GLTFLoader.js'
            ]) {
                try {
                    await loadScript(base);
                    if (THREE.GLTFLoader) return THREE.GLTFLoader;
                } catch (_) {}
            }

            try {
                const moduleUrl = 'https://esm.sh/three@' + version + '/examples/jsm/loaders/GLTFLoader.js?bundle';
                const module = await import(moduleUrl);
                if (module && module.GLTFLoader) return module.GLTFLoader;
            } catch (_) {}

            throw new Error('Bu Three.js sürümüyle uyumlu GLTFLoader bulunamadı.');
        })();

        try { return await loaderPromise; }
        catch (error) { loaderPromise = null; throw error; }
    }

    async function cloneObject(template) {
        let hasSkinnedMesh = false;
        template.traverse(object => { if (object.isSkinnedMesh) hasSkinnedMesh = true; });
        if (!hasSkinnedMesh) return template.clone(true);

        const THREE = global.THREE;
        if (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function') {
            return THREE.SkeletonUtils.clone(template);
        }

        if (!skeletonClonePromise) {
            const revision = String(THREE.REVISION || '').match(/^\d+$/);
            if (!revision) throw new Error('İskeletli GLB için Three.js sürümü belirlenemedi.');
            const version = '0.' + revision[0] + '.0';
            skeletonClonePromise = import('https://esm.sh/three@' + version + '/examples/jsm/utils/SkeletonUtils.js?bundle')
                .then(module => {
                    if (!module || typeof module.clone !== 'function') throw new Error('SkeletonUtils.clone bulunamadı.');
                    return module.clone;
                });
        }
        const clone = await skeletonClonePromise;
        return clone(template);
    }

    function matchName(name, entries) {
        const value = String(name || '').toLowerCase();
        return Array.isArray(entries) && entries.some(entry => value.includes(String(entry || '').toLowerCase()));
    }

    function materialRole(mesh, material, config) {
        const nodeNames = [];
        let node = mesh;
        while (node) {
            if (node.name) nodeNames.push(node.name);
            node = node.parent;
        }
        const names = nodeNames.concat(material && material.name ? [material.name] : []).join(' ').toLowerCase();
        const roles = config.materials || {};
        if (matchName(names, roles.paint)) return 'paint';
        if (matchName(names, roles.glass)) return 'glass';
        if (matchName(names, roles.stop)) return 'stop';
        if (matchName(names, roles.far)) return 'far';
        if (matchName(names, roles.hood)) return 'hood';
        if (/paint|bodywork|carbody|car_paint|carpaint|kaporta|boya|exterior/.test(names)) return 'paint';
        if (/glass|window|windshield|windscreen|cam/.test(names)) return 'glass';
        if (/brake.?light|tail.?light|taillight|rear.?light|stop.?lamp|\bstop\b|fren/.test(names)) return 'stop';
        if (/head.?light|headlamp|front.?lamp|front.?light|low.?beam|high.?beam|\bfar\b/.test(names)) return 'far';
        if (/hood|bonnet|kaput/.test(names)) return 'hood';
        return '';
    }

    function findNode(root, name) {
        const target = String(name || '').toLowerCase();
        let found = null;
        root.traverse(object => {
            if (!found && String(object.name || '').toLowerCase() === target) found = object;
        });
        return found;
    }

    function measureWheelLayout(root, config) {
        const THREE = global.THREE;
        const result = [];

        if (Array.isArray(config.manualWheels) && config.manualWheels.length === 4) {
            for (const point of config.manualWheels) {
                const world = root.localToWorld(new THREE.Vector3(point[0], point[1], point[2]));
                result.push({ x: world.x, y: world.y, z: world.z, radius: config.wheelRadius * root.scale.x });
            }
        } else if (Array.isArray(config.wheelNodes)) {
            for (const name of config.wheelNodes) {
                const object = findNode(root, name);
                if (!object) continue;
                const box = new THREE.Box3().setFromObject(object);
                const center = new THREE.Vector3();
                let radius = config.wheelRadius ? config.wheelRadius * root.scale.x : 0;

                if (!box.isEmpty()) {
                    const size = box.getSize(new THREE.Vector3());
                    box.getCenter(center);
                    radius = Math.max(size.y, size.z) * 0.5;
                } else {
                    object.getWorldPosition(center);
                }
                if (![center.x, center.y, center.z].every(Number.isFinite) || !positive(radius)) continue;
                result.push({ x: center.x, y: center.y, z: center.z, radius });
            }
        }

        const frontSign = config.frontZSign === -1 ? -1 : 1;
        result.sort((a, b) => (b.z - a.z) * frontSign || a.x - b.x);
        return result.length === 4 ? result : null;
    }

    function cloneForUse(template, config) {
        return cloneObject(template).then(copy => {
            const hiddenNames = new Set((config.hideNodes || []).map(name => String(name).toLowerCase()));
            const hiddenMaterials = new Set((config.hideMaterials || []).map(name => String(name).toLowerCase()));
            copy.traverse(object => {
                let ancestor = object, hidden = false;
                while (ancestor) {
                    if (hiddenNames.has(String(ancestor.name || '').toLowerCase())) { hidden = true; break; }
                    ancestor = ancestor.parent;
                }
                if (hidden) { object.visible = false; return; }
                if (!object.isMesh) return;
                object.castShadow = true;
                object.receiveShadow = true;
                const cloneMaterial = material => {
                    if (!material || typeof material.clone !== 'function') return material;
                    const result = material.clone();
                    result.userData = Object.assign({}, material.userData || {});
                    if (hiddenMaterials.has(String(result.name || '').toLowerCase())) result.visible = false;
                    const role = materialRole(object, result, config);
                    if (role) result.userData.sehirGLBRole = role;
                    if (role === 'glass') result.userData.asilCam = 'ozel';
                    return result;
                };
                object.material = Array.isArray(object.material)
                    ? object.material.map(cloneMaterial)
                    : cloneMaterial(object.material);
            });
            return copy;
        });
    }

    function prepareTemplate(gltf, id, config, options) {
        const THREE = global.THREE;
        const source = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
        if (!source) throw new Error('GLB içinde görüntülenebilir sahne bulunamadı.');

        const root = new THREE.Group();
        root.name = 'SehirGLB_' + id;
        root.add(source);
        root.rotation.y = Number.isFinite(config.rotationY) ? config.rotationY : 0;
        root.updateMatrixWorld(true);

        let bounds = new THREE.Box3().setFromObject(root);
        if (bounds.isEmpty()) throw new Error('GLB modelinde 3D geometri bulunamadı.');
        const size = bounds.getSize(new THREE.Vector3());
        if (![size.x, size.y, size.z].every(positive)) throw new Error('GLB model ölçüleri geçersiz.');

        let scale = config.scale;
        if (!positive(scale) && config.autoFit !== false) {
            const ratios = [];
            if (positive(options.targetWidth)) ratios.push(options.targetWidth / size.x);
            if (positive(options.targetLength)) ratios.push(options.targetLength / size.z);
            scale = ratios.length ? Math.min.apply(null, ratios) : 1;
        }
        if (!positive(scale)) scale = 1;

        root.scale.setScalar(scale);
        root.updateMatrixWorld(true);
        bounds = new THREE.Box3().setFromObject(root);
        const center = bounds.getCenter(new THREE.Vector3());
        root.position.x -= center.x;
        root.position.y -= bounds.min.y;
        root.position.z -= center.z;
        root.updateMatrixWorld(true);
        return { root, wheels: measureWheelLayout(root, config), size: bounds.getSize(new THREE.Vector3()) };
    }

    function alignWheelPivots(wheelPivots, layout) {
        if (!Array.isArray(wheelPivots) || wheelPivots.length !== 4 || !Array.isArray(layout) || layout.length !== 4) return false;
        for (let i = 0; i < 4; i++) {
            const wheel = wheelPivots[i];
            const item = layout[i];
            if (!wheel || !wheel.pivot || !wheel.donen || !positive(item.radius)) return false;
            const baseRadius = wheel.donen.userData.baseR || wheel.donen.userData.r || item.radius;
            const factor = item.radius / baseRadius;
            wheel.donen.scale.setScalar(factor);
            wheel.pivot.children.forEach(child => {
                if (child !== wheel.donen) child.scale.setScalar(factor);
            });
            wheel.donen.userData.baseR = baseRadius;
            wheel.donen.userData.r = item.radius;
            wheel.pivot.position.set(item.x, item.y, item.z);
            wheel.x = item.x;
            wheel.z = item.z;
        }
        return true;
    }

    async function install(state, bodyGroup, instance) {
        if (!bodyGroup || !state.template || !instance) return;
        const token = instance.token;
        const replacement = await cloneForUse(state.template, VEHICLE_MODELS[state.id]);
        if (bodyGroup.userData.ssGLBToken !== token) return;

        // Yeni GLB örneği hazırlandıktan sonra eski gövde değiştirilir.
        while (bodyGroup.children.length) bodyGroup.remove(bodyGroup.children[0]);
        bodyGroup.add(replacement);
        bodyGroup.userData.sehirGLBLoaded = true;
        bodyGroup.userData.sehirGLBId = state.id;
        if (state.wheelLayout) alignWheelPivots(instance.wheelPivots, state.wheelLayout);

        const wheelCallback = bodyGroup.userData.ssGLBWheelsOnReady;
        if (typeof wheelCallback === 'function') {
            try { wheelCallback(state.id, state.wheelLayout); }
            catch (error) { console.warn('[Şehir Sürüşü] GLB tekerlek ayarı yenilenemedi:', error); }
        }
        const callback = bodyGroup.userData.ssGLBOnReady;
        if (typeof callback === 'function') {
            try { callback(state.id); }
            catch (error) { console.warn('[Şehir Sürüşü] GLB sonrası modifiye yenilenemedi:', error); }
        }
        state.instances.delete(bodyGroup);
    }

    function startLoad(state, options) {
        const config = VEHICLE_MODELS[state.id];
        if (!config || !config.url) return Promise.resolve(null);
        state.status = 'loading';
        state.options = options || state.options || {};
        state.error = null;

        return (async () => {
            const Loader = await getLoaderClass();
            const loader = new Loader();
            if (typeof loader.setCrossOrigin === 'function') loader.setCrossOrigin('anonymous');
            const gltf = await new Promise((resolve, reject) => loader.load(config.url, resolve, undefined, reject));
            const prepared = prepareTemplate(gltf, state.id, config, state.options);
            state.template = prepared.root;
            state.wheelLayout = prepared.wheels;
            state.status = 'ready';
            for (const [bodyGroup, instance] of Array.from(state.instances.entries())) {
                try { await install(state, bodyGroup, instance); }
                catch (error) { console.warn('[Şehir Sürüşü] GLB örneği kurulamadı:', error); }
            }
            state.instances.clear();
            emit('sehir-glb-ready', { id: state.id });
            return state.template;
        })().catch(error => {
            state.status = 'error';
            state.error = error && error.message ? error.message : String(error);
            console.warn('[Şehir Sürüşü] ' + state.id + ' modeli yüklenemedi; mevcut araç korunuyor:', state.error);
            emit('sehir-glb-error', { id: state.id, message: state.error });
            return null;
        });
    }

    function processLoadQueue() {
        while (activeLoads < MAX_CONCURRENT_LOADS && loadQueue.length) {
            const state = loadQueue.shift();
            if (!state || state.status !== 'queued') continue;
            activeLoads++;
            startLoad(state, state.options).then(result => {
                if (typeof state.resolveQueued === 'function') state.resolveQueued(result);
            }).finally(() => {
                state.resolveQueued = null;
                activeLoads = Math.max(0, activeLoads - 1);
                processLoadQueue();
            });
        }
    }

    function enqueueLoad(state, options) {
        if (state.status === 'ready') return Promise.resolve(state.template);
        if (state.status === 'loading' || state.status === 'queued') return state.promise;
        if (state.status === 'error') return Promise.resolve(null);

        state.options = options || state.options || {};
        state.status = 'queued';
        state.promise = new Promise(resolve => { state.resolveQueued = resolve; });
        loadQueue.push(state);
        processLoadQueue();
        return state.promise;
    }

    function useBody(id, bodyGroup, options, wheelPivots) {
        const config = VEHICLE_MODELS[id];
        if (!config || !config.url || !bodyGroup) return false;
        const state = stateFor(id);
        const instance = { wheelPivots: wheelPivots || [], token: {} };
        bodyGroup.userData.ssGLBToken = instance.token;
        state.instances.set(bodyGroup, instance);
        if (state.template) {
            install(state, bodyGroup, instance).catch(error => {
                state.instances.delete(bodyGroup);
                console.warn('[Şehir Sürüşü] GLB örneği kurulamadı:', error);
            });
            return true;
        }
        if (state.status === 'error') {
            state.instances.delete(bodyGroup);
            return false;
        }
        enqueueLoad(state, options || {});
        return true;
    }

    function release(bodyGroup) {
        if (!bodyGroup) return;
        states.forEach(state => state.instances.delete(bodyGroup));
        bodyGroup.userData.ssGLBToken = null;
    }

    function applyMaterialRole(bodyGroup, role, material) {
        if (!bodyGroup || !role || !material) return 0;
        let replaced = 0;
        bodyGroup.traverse(object => {
            if (!object.isMesh) return;
            const replace = current => {
                if (current && current.userData && current.userData.sehirGLBRole === role) {
                    replaced++;
                    return material;
                }
                return current;
            };
            object.material = Array.isArray(object.material)
                ? object.material.map(replace)
                : replace(object.material);
        });
        return replaced;
    }

    function applyPaint(bodyGroup, color) {
        if (!bodyGroup || !color) return;
        const hex = typeof color === 'number' ? color : (color.getHex ? color.getHex() : null);
        if (!Number.isFinite(hex)) return;
        bodyGroup.traverse(object => {
            if (!object.isMesh) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach(material => {
                if (material && material.userData && material.userData.sehirGLBRole === 'paint' && material.color) {
                    material.color.setHex(hex);
                    material.needsUpdate = true;
                }
            });
        });
    }

    function getStatus(id) {
        const config = VEHICLE_MODELS[id], state = states.get(id);
        if (!config || !config.url) return 'disabled';
        return state ? state.status : 'idle';
    }

    function retry(id) {
        const config = VEHICLE_MODELS[id];
        if (!config || !config.url) return Promise.resolve(null);
        const state = stateFor(id);
        if (state.status === 'loading' || state.status === 'queued') return state.promise;
        if (state.status === 'ready') return Promise.resolve(state.template);
        state.status = 'idle';
        state.promise = null;
        state.template = null;
        state.wheelLayout = null;
        state.error = null;
        return enqueueLoad(state, state.options);
    }

    global.SehirGLB = { manifest: VEHICLE_MODELS, useBody, applyPaint, applyMaterialRole, release, getStatus, retry };
})(window);