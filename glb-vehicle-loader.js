/* Şehir Sürüşü — GLB araç yükleme katmanı.
 * Boş model yolları bilerek korunur: gerçek GLB dosyaları eklenmeden oyun,
 * mevcut prosedürel araçlarla normal şekilde çalışmaya devam eder.
 */
(function (global) {
    'use strict';

    const VEHICLE_MODELS = {
        baslangic: { url: '', rotationY: Math.PI, scale: null, autoFit: true, hideNodes: [], materials: { paint: [], glass: [], stop: [], far: [], hood: [] } },
        kivilcim:  { url: '', rotationY: Math.PI, scale: null, autoFit: true, hideNodes: [], materials: { paint: [], glass: [], stop: [], far: [], hood: [] } },
        boga:      { url: '', rotationY: Math.PI, scale: null, autoFit: true, hideNodes: [], materials: { paint: [], glass: [], stop: [], far: [], hood: [] } },
        daghan:    { url: '', rotationY: Math.PI, scale: null, autoFit: true, hideNodes: [], materials: { paint: [], glass: [], stop: [], far: [], hood: [] } },
        poyraz:    { url: '', rotationY: Math.PI, scale: null, autoFit: true, hideNodes: [], materials: { paint: [], glass: [], stop: [], far: [], hood: [] } },
        kasirga:   { url: '', rotationY: Math.PI, scale: null, autoFit: true, hideNodes: [], materials: { paint: [], glass: [], stop: [], far: [], hood: [] } }
    };

    const states = new Map();
    const loadQueue = [];
    const MAX_CONCURRENT_LOADS = 2;
    let activeLoads = 0;
    let loaderPromise = null;

    function emit(name, detail) {
        try { global.dispatchEvent(new CustomEvent(name, { detail })); } catch (_) {}
    }

    function positive(value) {
        return Number.isFinite(value) && value > 0;
    }

    function stateFor(id) {
        let state = states.get(id);
        if (!state) {
            state = { id, status: 'idle', promise: null, template: null, error: null, instances: new Set(), options: {} };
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
            const revision = String(THREE.REVISION || '').match(/^\\d+$/);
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
        if (/brake.?light|tail.?light|taillight|rear.?light|stop.?lamp|\\bstop\\b|fren/.test(names)) return 'stop';
        if (/head.?light|headlamp|front.?lamp|front.?light|low.?beam|high.?beam|\\bfar\\b/.test(names)) return 'far';
        if (/hood|bonnet|kaput/.test(names)) return 'hood';
        return '';
    }

    function cloneForUse(template, config) {
        const copy = template.clone(true);
        const hiddenNames = new Set((config.hideNodes || []).map(name => String(name).toLowerCase()));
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
    }

    function prepareTemplate(gltf, id, config, options) {
        const THREE = global.THREE;
        const source = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
        if (!source) throw new Error('GLB içinde görüntülenebilir sahne bulunamadı.');

        const root = new THREE.Group();
        root.name = 'SehirGLB_' + id;
        root.add(source);
        root.rotation.y = Number.isFinite(config.rotationY) ? config.rotationY : Math.PI;
        root.updateMatrixWorld(true);

        let bounds = new THREE.Box3().setFromObject(root);
        if (bounds.isEmpty()) throw new Error('GLB modelinde 3D geometri bulunamadı.');
        let size = bounds.getSize(new THREE.Vector3());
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
        return root;
    }

    function install(state, bodyGroup) {
        if (!bodyGroup || !state.template) return;
        // Önce yeni örneği üret; klonlama başarısızsa mevcut model silinmesin.
        const replacement = cloneForUse(state.template, VEHICLE_MODELS[state.id]);
        while (bodyGroup.children.length) bodyGroup.remove(bodyGroup.children[0]);
        bodyGroup.add(replacement);
        bodyGroup.userData.sehirGLBLoaded = true;
        bodyGroup.userData.sehirGLBId = state.id;
        const callback = bodyGroup.userData.ssGLBOnReady;
        if (typeof callback === 'function') {
            try { callback(state.id); }
            catch (error) { console.warn('[Şehir Sürüşü] GLB sonrası modifiye yenilenemedi:', error); }
        }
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
            state.template = prepareTemplate(gltf, state.id, config, state.options);
            state.status = 'ready';
            for (const instance of Array.from(state.instances)) {
                try { install(state, instance); }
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

    function useBody(id, bodyGroup, options) {
        const config = VEHICLE_MODELS[id];
        if (!config || !config.url || !bodyGroup) return false;
        const state = stateFor(id);
        if (state.template) {
            install(state, bodyGroup);
            return true;
        }
        if (state.status === 'error') return false;
        state.instances.add(bodyGroup);
        enqueueLoad(state, options || {});
        return true;
    }

    function release(bodyGroup) {
        if (bodyGroup) states.forEach(state => state.instances.delete(bodyGroup));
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
        state.error = null;
        return enqueueLoad(state, state.options);
    }

    global.SehirGLB = { manifest: VEHICLE_MODELS, useBody, applyPaint, applyMaterialRole, release, getStatus, retry };
})(window);
