import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useRef, useState, useSyncExternalStore } from "react";
import type { ShaderMaterial } from "three";

const vertexShader = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// A slow, dark silk for the roadmap header.
const fragmentShader = `
varying vec2 vUv;

uniform float uTime;

const vec3  COLOR = vec3(0.13333); // #222222
const float SPEED = 4.0;
const float NOISE_INTENSITY = 0.4;

const float e = 2.71828182845904523536;

float noise(vec2 texCoord) {
  float G = e;
  vec2  r = (G * sin(G * texCoord));
  return fract(r.x * r.y * (1.0 + texCoord.x));
}

void main() {
  float rnd     = noise(gl_FragCoord.xy);
  vec2  tex     = vUv;
  float tOffset = SPEED * uTime;

  tex.y += 0.03 * sin(8.0 * tex.x - tOffset);

  float pattern = 0.6 +
                  0.4 * sin(5.0 * (tex.x + tex.y +
                                   cos(3.0 * tex.x + 5.0 * tex.y) +
                                   0.02 * tOffset) +
                           sin(20.0 * (tex.x + tex.y - 0.1 * tOffset)));

  vec4 col = vec4(COLOR, 1.0) * vec4(pattern) - rnd / 15.0 * NOISE_INTENSITY;
  col.a = 1.0;
  gl_FragColor = col;
}
`;

function SilkPlane() {
	const { viewport } = useThree();
	const material = useRef<ShaderMaterial>(null);
	// Created once, so a re-render (a resize) does not hand the material fresh uniforms and restart the time.
	const [uniforms] = useState(() => ({ uTime: { value: 0 } }));

	useFrame((_state, delta) => {
		const time = material.current?.uniforms.uTime;

		if (time) time.value += 0.1 * delta;
	});

	return (
		<mesh scale={[viewport.width, viewport.height, 1]}>
			<planeGeometry args={[1, 1, 1, 1]} />
			<shaderMaterial
				ref={material}
				uniforms={uniforms}
				vertexShader={vertexShader}
				fragmentShader={fragmentShader}
			/>
		</mesh>
	);
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const onReducedMotionChange = (onChange: () => void) => {
	const query = window.matchMedia(REDUCED_MOTION);
	query.addEventListener("change", onChange);

	return () => query.removeEventListener("change", onChange);
};

/** An animated silk texture that fills its positioned parent, behind the content. */
export const Silk = () => {
	const reduceMotion = useSyncExternalStore(
		onReducedMotionChange,
		() => window.matchMedia(REDUCED_MOTION).matches,
		() => false,
	);

	return (
		<Canvas
			dpr={[1, 2]}
			// "demand" draws the first frame and then holds it still.
			frameloop={reduceMotion ? "demand" : "always"}
			style={{ position: "absolute", inset: 0, zIndex: -1 }}
		>
			<SilkPlane />
		</Canvas>
	);
};
