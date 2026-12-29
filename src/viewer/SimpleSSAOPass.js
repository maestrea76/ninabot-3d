import {
  DepthTexture,
  DepthStencilFormat,
  UnsignedIntType,
  LinearFilter,
  MeshDepthMaterial,
  NearestFilter,
  NoBlending,
  RGBADepthPacking,
  ShaderMaterial,
  UniformsUtils,
  WebGLRenderTarget,
} from 'three'
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const SSAOShader = {
  uniforms: {
    tDepth: { value: null },
    resolution: { value: null },
    cameraNear: { value: 1 },
    cameraFar: { value: 2000 },
    intensity: { value: 0.55 },
    radius: { value: 8 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDepth;
    uniform vec2 resolution;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform float intensity;
    uniform float radius;
    varying vec2 vUv;

    float readDepth(vec2 uv) {
      float fragCoordZ = texture2D(tDepth, uv).x;
      float viewZ = perspectiveDepthToViewZ(fragCoordZ, cameraNear, cameraFar);
      return viewZ;
    }

    void main() {
      float depth = readDepth(vUv);
      if (depth > -cameraNear) {
        gl_FragColor = vec4(1.0);
        return;
      }
      vec2 texel = radius / resolution;
      float ao = 0.0;
      ao += step(depth + 0.35, readDepth(vUv + vec2(texel.x, 0.0)));
      ao += step(depth + 0.35, readDepth(vUv - vec2(texel.x, 0.0)));
      ao += step(depth + 0.35, readDepth(vUv + vec2(0.0, texel.y)));
      ao += step(depth + 0.35, readDepth(vUv - vec2(0.0, texel.y)));
      ao += step(depth + 0.55, readDepth(vUv + texel));
      ao += step(depth + 0.55, readDepth(vUv - texel));
      ao += step(depth + 0.55, readDepth(vUv + vec2(texel.x, -texel.y)));
      ao += step(depth + 0.55, readDepth(vUv + vec2(-texel.x, texel.y)));
      ao = 1.0 - intensity * (ao / 8.0);
      gl_FragColor = vec4(vec3(ao), 1.0);
    }
  `,
}

export class SimpleSSAOPass extends Pass {
  constructor(scene, camera, width, height) {
    super()
    this.scene = scene
    this.camera = camera
    this.depthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
    this.depthMaterial.blending = NoBlending

    this.depthTarget = new WebGLRenderTarget(width, height, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    })
    this.depthTarget.depthTexture = new DepthTexture(width, height)
    this.depthTarget.depthTexture.format = DepthStencilFormat
    this.depthTarget.depthTexture.type = UnsignedIntType

    this.ssaoMaterial = new ShaderMaterial({
      uniforms: UniformsUtils.clone(SSAOShader.uniforms),
      vertexShader: SSAOShader.vertexShader,
      fragmentShader: SSAOShader.fragmentShader,
    })
    this.ssaoMaterial.uniforms.resolution.value = { x: width, y: height }
    this.ssaoMaterial.uniforms.tDepth.value = this.depthTarget.depthTexture

    this.blurMaterial = new ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        resolution: { value: { x: width, y: height } },
      },
      vertexShader: SSAOShader.vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 resolution;
        varying vec2 vUv;
        void main() {
          vec2 texel = 1.0 / resolution;
          float c = texture2D(tDiffuse, vUv).r * 0.4;
          c += texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).r * 0.15;
          c += texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).r * 0.15;
          c += texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).r * 0.15;
          c += texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).r * 0.15;
          gl_FragColor = vec4(vec3(c), 1.0);
        }
      `,
    })

    this.combineMaterial = new ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tAO: { value: null },
      },
      vertexShader: SSAOShader.vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tAO;
        varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          float ao = texture2D(tAO, vUv).r;
          gl_FragColor = vec4(color.rgb * ao, color.a);
        }
      `,
    })

    this.aoTarget = new WebGLRenderTarget(width, height, { minFilter: LinearFilter, magFilter: LinearFilter })
    this.blurTarget = new WebGLRenderTarget(width, height, { minFilter: LinearFilter, magFilter: LinearFilter })
    this.quad = new FullScreenQuad(null)
  }

  setSize(width, height) {
    this.depthTarget.setSize(width, height)
    this.aoTarget.setSize(width, height)
    this.blurTarget.setSize(width, height)
    this.ssaoMaterial.uniforms.resolution.value = { x: width, y: height }
    this.blurMaterial.uniforms.resolution.value = { x: width, y: height }
  }

  render(renderer, writeBuffer, readBuffer) {
    const override = this.scene.overrideMaterial
    this.scene.overrideMaterial = this.depthMaterial
    renderer.setRenderTarget(this.depthTarget)
    renderer.clear()
    renderer.render(this.scene, this.camera)
    this.scene.overrideMaterial = override

    this.ssaoMaterial.uniforms.cameraNear.value = this.camera.near
    this.ssaoMaterial.uniforms.cameraFar.value = this.camera.far
    this.quad.material = this.ssaoMaterial
    renderer.setRenderTarget(this.aoTarget)
    this.quad.render(renderer)

    this.blurMaterial.uniforms.tDiffuse.value = this.aoTarget.texture
    this.quad.material = this.blurMaterial
    renderer.setRenderTarget(this.blurTarget)
    this.quad.render(renderer)

    this.combineMaterial.uniforms.tDiffuse.value = readBuffer.texture
    this.combineMaterial.uniforms.tAO.value = this.blurTarget.texture
    this.quad.material = this.combineMaterial
    if (this.renderToScreen) {
      renderer.setRenderTarget(null)
    } else {
      renderer.setRenderTarget(writeBuffer)
      if (this.clear) renderer.clear()
    }
    this.quad.render(renderer)
  }

  dispose() {
    this.depthTarget.dispose()
    this.aoTarget.dispose()
    this.blurTarget.dispose()
    this.depthMaterial.dispose()
    this.ssaoMaterial.dispose()
    this.blurMaterial.dispose()
    this.combineMaterial.dispose()
    this.quad.dispose()
  }
}
