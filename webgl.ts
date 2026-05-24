import * as THREE from 'three';

// ==========================================
// SHADER 1: LIQUID SILK / EVENT HORIZON (BG)
// ==========================================
const liquidVertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
}
`;

const liquidFragmentShader = `
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_scrollProgress;

varying vec2 vUv;

// Hash function & 2D Noise
float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}
float noise(vec2 x) {
    vec2 p = floor(x);
    vec2 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(p + vec2(0));
    float b = hash(p + vec2(1, 0));
    float c = hash(p + vec2(0, 1));
    float d = hash(p + vec2(1, 1));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// fBm
const mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
float fbm(vec2 p) {
    float f = 0.0;
    f += 0.5000 * noise(p); p = m * p * 2.02;
    f += 0.2500 * noise(p); p = m * p * 2.03;
    f += 0.1250 * noise(p); p = m * p * 2.01;
    f += 0.0625 * noise(p);
    return f / 0.9375;
}

void main() {
    vec2 p = -1.0 + 2.0 * vUv;
    p.x *= u_resolution.x / u_resolution.y;
    
    vec2 mouseEffect = u_mouse * 0.2;
    
    vec2 q = vec2(0.0);
    q.x = fbm(p + 0.1 * u_time + mouseEffect);
    q.y = fbm(p + vec2(1.0));
    
    vec2 r = vec2(0.0);
    r.x = fbm(p + 1.0 * q + vec2(1.7, 9.2) + 0.15 * u_time);
    r.y = fbm(p + 1.0 * q + vec2(8.3, 2.8) + 0.126 * u_time);
    
    float f = fbm(p + r);
    
    // Vivid Aqua-blue to Pitch Black
    vec3 col = mix(vec3(0.0), vec3(0.0, 0.3, 0.7), clamp(f * 2.0, 0.0, 1.0));
    col = mix(col, vec3(0.0, 0.7, 0.9), clamp(length(q), 0.0, 1.0));
    col = mix(col, vec3(0.5, 1.0, 1.0), clamp(length(r.x), 0.0, 1.0));
    
    // Deepen shadows exponentially
    col *= f * f * f * 5.0;
    col *= 1.0 - 0.4 * length(p);

    // Event Horizon Logic
    float maxRadius = length(vec2(u_resolution.x / u_resolution.y, 1.0)) * 1.5;
    float expandProgress = smoothstep(0.4, 0.6, u_scrollProgress);
    float baseRadius = 0.25 + 0.015 * sin(u_time * 2.5);
    float currentRadius = mix(baseRadius, maxRadius, expandProgress);
    
    float dist = length(p - mouseEffect * 0.3);
    float edgeBlur = mix(0.1, 0.8, expandProgress);
    float pupilMask = smoothstep(currentRadius, currentRadius + edgeBlur, dist);
    
    col *= pupilMask;

    gl_FragColor = vec4(col, 1.0);
}
`;

// ==========================================
// SHADER 2: THE NEBULA (Particles / Stars)
// ==========================================
const particleVertexShader = `
uniform float u_time;
uniform float u_audioPulse;
uniform float u_scrollProgress;
attribute float a_random;

varying float v_alpha;
varying vec3 v_color;

void main() {
    // Fade in between 0.55 and 0.70 scroll progress
    float opacity = smoothstep(0.55, 0.70, u_scrollProgress);

    vec3 pos = position;
    
    // Abstract continuous forward movement (warp speed)
    pos.z += u_time * 250.0; // faster for infinite effect
    
    // Dynamic looping volume wrapper
    // It loops from z = -1000 to z = 0 right in front of the camera
    pos.z = fract(pos.z / 1000.0) * 1000.0 - 1000.0;

    // Synesthesia Audio Reactivity: Pulse outward gently on bass spikes
    vec2 dir = normalize(pos.xy);
    pos.xy += dir * u_audioPulse * a_random * 80.0; // Burst outward

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    
    // High-end size attenuation logic capped to avoid massive particles up close
    float zDist = max(-mvPosition.z, 5.0);
    gl_PointSize = (2.0 + u_audioPulse * 25.0) * (500.0 / zDist) * a_random; // scale up
    gl_Position = projectionMatrix * mvPosition;

    // Vivid Aqua-blue (#00FFFF to #00BFFF) to deep Indigo in the distance
    vec3 aqua1 = vec3(0.0, 1.0, 1.0); // #00FFFF
    vec3 aqua2 = vec3(0.0, 0.75, 1.0); // #00BFFF
    vec3 indigo = vec3(0.1, 0.0, 0.3); // Deep Indigo
    
    // Closer particles are aqua, further particles become indigo
    float zFactor = smoothstep(-100.0, -900.0, pos.z);
    
    vec3 aquaMix = mix(aqua1, aqua2, a_random);
    v_color = mix(aquaMix, indigo, zFactor + a_random * 0.2 - u_audioPulse * 0.3);
    
    // Depth-based fade (fades out at deep max far plane, and near near-plane)
    float zFade = smoothstep(-1000.0, -800.0, pos.z) * smoothstep(-10.0, -200.0, pos.z);
    
    // Calculate final alpha to pass to fragment
    v_alpha = opacity * zFade * (0.1 + u_audioPulse * 1.5);
}
`;

const particleFragmentShader = `
varying float v_alpha;
varying vec3 v_color;

// Expose audio pulse globally for fragment blending (although v_alpha handles it, we can push brightness more)
uniform float u_audioPulse;

void main() {
    if (v_alpha <= 0.0) discard;

    // Calculate circular point
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    
    // Extremely soft ethereal glow curve (alpha scaling)
    float glow = smoothstep(0.5, 0.1, dist);

    // Increase glowing intensity based on u_audioPulse, clamping to avoid over-exposure
    float brightness = 1.0 + u_audioPulse * 1.5;

    gl_FragColor = vec4(v_color * brightness, glow * v_alpha);
}
`;

// ==========================================
// MAIN WEBGL INITIALIZATION EXPORT
// ==========================================
export function initWebGL(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  // CRUCIAL: Allow manual layered clearing
  renderer.autoClear = false;

  // 1. LIQUID BACKGROUND SETUP (Ortho)
  const bgScene = new THREE.Scene();
  const bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  bgCamera.position.z = 1;
  const bgUniforms = {
    u_time: { value: 0.0 },
    u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    u_mouse: { value: new THREE.Vector2(0.0, 0.0) },
    u_scrollProgress: { value: 0.0 },
  };
  const bgMaterial = new THREE.ShaderMaterial({
    vertexShader: liquidVertexShader,
    fragmentShader: liquidFragmentShader,
    uniforms: bgUniforms,
    depthWrite: false,
    depthTest: false,
  });
  const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMaterial);
  bgScene.add(bgMesh);

  // 2. NEBULA PARTICLE SETUP (Perspective)
  const nebulaScene = new THREE.Scene();
  const nebulaCamera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
  nebulaCamera.position.z = 0;

  const count = 150000; // 150k High Performance Particles
  const positions = new Float32Array(count * 3);
  const randoms = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Distribute via a hollow cylindrical tunnel wrapper
    const r = 15.0 + Math.pow(Math.random(), 1.5) * 400.0; 
    const theta = Math.random() * Math.PI * 2;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.sin(theta) * r;
    positions[i * 3 + 2] = -Math.random() * 1000.0; // Random slice down the tunnel
    randoms[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('a_random', new THREE.BufferAttribute(randoms, 1));

  const nebulaUniforms = {
    u_time: { value: 0.0 },
    u_audioPulse: { value: 0.0 },
    u_scrollProgress: { value: 0.0 },
  };
  
  const nebulaMaterial = new THREE.ShaderMaterial({
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    uniforms: nebulaUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false, // Ensures glowing particles overlap cleanly without z-fighting
  });

  const particles = new THREE.Points(geometry, nebulaMaterial);
  nebulaScene.add(particles);

  // 3. AUDIO API SETUP (Synthesizer Fallback Included)
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let dataArray: Uint8Array | null = null;
  let isAudioReady = false;

  const initAudio = async () => {
    if (isAudioReady) return;
    
    // Initialize exactly on strict user interaction gesture
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256; 
    dataArray = new Uint8Array(analyser.frequencyBinCount);

    try {
      // User Req: Safely fetch the placeholder track
      const res = await fetch('/iris.mp3');
      if (!res.ok) throw new Error("Track not found");
      const arrayBuffer = await res.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      
      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = true;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      source.start();
      
    } catch (err) {
      console.warn("Could not find '/iris.mp3'. Initializing Procedural Drone Generator instead.");
      // Procedural Ethereal Sub-Bass drone to ensure the visual synesthesia works seamlessly!
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 55; // Hypnotic deep frequency
      
      const lfo = audioCtx.createOscillator();
      lfo.frequency.value = 1.2; // Rhythmic pulse trigger
      const lfoGain = audioCtx.createGain();
      lfoGain.gain.value = 25;
      lfo.connect(osc.frequency);
      lfo.start();

      const gain = audioCtx.createGain();
      gain.gain.value = 0.5;
      
      osc.connect(gain);
      gain.connect(analyser);
      analyser.connect(audioCtx.destination); // Play locally
      osc.start();
    }

    if (audioCtx.state === 'suspended') audioCtx.resume();
    isAudioReady = true;
  };

  // Bind to click/touch once to bypass Autoplay DOM policy
  window.addEventListener('click', initAudio, { once: true });
  window.addEventListener('touchstart', initAudio, { once: true });

  // 4. INTERACTION TRACKING
  const targetMouse = new THREE.Vector2(0.0, 0.0);
  const currentMouse = new THREE.Vector2(0.0, 0.0);
  const onMouseMove = (event: MouseEvent) => {
    targetMouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    targetMouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  };
  window.addEventListener('mousemove', onMouseMove);

  // 5. RESIZE HANDLER
  const onResize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    bgUniforms.u_resolution.value.set(window.innerWidth, window.innerHeight);
    nebulaCamera.aspect = window.innerWidth / window.innerHeight;
    nebulaCamera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);

  // 6. MAIN LAYERED RENDER LOOP
  const clock = new THREE.Clock();
  let animationFrameId: number;

  const render = () => {
    const time = clock.getElapsedTime();
    const scrollVal = window.customScrollProgress || 0;

    // Frame update global uniforms
    bgUniforms.u_time.value = time;
    bgUniforms.u_scrollProgress.value = scrollVal;
    
    nebulaUniforms.u_time.value = time;
    nebulaUniforms.u_scrollProgress.value = scrollVal;

    // Damped Mouse
    currentMouse.lerp(targetMouse, 0.05);
    bgUniforms.u_mouse.value.copy(currentMouse);

    // Dynamic Audio Extraction (BASS band focus)
    if (isAudioReady && analyser && dataArray) {
      analyser.getByteFrequencyData(dataArray);
      let bassSum = 0;
      // Isolate the low-frequency bins
      for (let i = 0; i < 10; i++) {
        bassSum += dataArray[i];
      }
      // Normalize to a tight 0.0-1.0 coefficient
      const pulse = (bassSum / 10) / 255.0;
      // Exponential envelope to make spikes sharper for the nebula
      nebulaUniforms.u_audioPulse.value = Math.pow(pulse, 2.0); 
    }

    // --- EXPERIENTIAL ARCHITECTURE LAYER RENDERING ---
    // 1st Layer: Wipe the canvas
    renderer.clear();
    
    // 2nd Layer: Draw Liquid Background Shader
    renderer.render(bgScene, bgCamera);
    
    // 3rd Layer: Wipe ONLY the Z-buffer depth
    renderer.clearDepth();
    
    // 4th Layer: Safely render 3D overlapping Particles on top of the 2D background void
    renderer.render(nebulaScene, nebulaCamera);

    animationFrameId = requestAnimationFrame(render);
  };

  render();

  return () => {
    cancelAnimationFrame(animationFrameId);
    window.removeEventListener('click', initAudio);
    window.removeEventListener('touchstart', initAudio);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('resize', onResize);
    
    // Deep cleanup to prevent memory leaks in React lifecycle
    geometry.dispose();
    bgMaterial.dispose();
    nebulaMaterial.dispose();
    renderer.dispose();
    if (audioCtx) audioCtx.close();
  };
}
