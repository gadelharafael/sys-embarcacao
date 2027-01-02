// Reconhecimento facial fora da tela principal (adaptado do Logística DOP): face-api com WASM, ou CPU.
'use strict'
const BASE = new URL('./', self.location.href).href

importScripts(BASE + 'face-api.js')

// O face-api não reconhece um worker: informa o mínimo (só trabalhamos com os pixels).
const semUso = (nome) =>
  function () {
    throw new Error(nome + ' não existe no worker')
  }
faceapi.env.setEnv({
  Canvas: semUso('Canvas'),
  CanvasRenderingContext2D: semUso('CanvasRenderingContext2D'),
  Image: semUso('Image'),
  ImageData: self.ImageData,
  Video: semUso('Video'),
  createCanvasElement: () => new OffscreenCanvas(1, 1),
  createImageElement: semUso('createImageElement'),
  createVideoElement: semUso('createVideoElement'),
  fetch: self.fetch.bind(self),
  readFile: semUso('readFile'),
})

async function iniciar() {
  const tf = faceapi.tf
  try {
    const caminhos = (tf.wasm && tf.wasm.setWasmPaths) || tf.setWasmPaths
    caminhos(BASE + 'wasm/')
    await tf.setBackend('wasm')
    await tf.ready()
  } catch (erro) {
    console.warn('WASM indisponível, usando CPU:', erro)
    await tf.setBackend('cpu')
    await tf.ready()
  }
  if (tf.env().set) tf.env().set('PROD', true)
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(BASE + 'models'),
    faceapi.nets.faceLandmark68Net.loadFromUri(BASE + 'models'),
    faceapi.nets.faceRecognitionNet.loadFromUri(BASE + 'models'),
  ])
}

async function detectar(mensagem) {
  const imagem = new ImageData(new Uint8ClampedArray(mensagem.pixels), mensagem.width, mensagem.height)
  const entrada = faceapi.tf.browser.fromPixels(imagem)
  try {
    for (const [inputSize, scoreThreshold] of mensagem.passadas) {
      const r = await faceapi
        .detectSingleFace(entrada, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold }))
        .withFaceLandmarks()
        .withFaceDescriptor()
      if (r)
        return {
          descritor: Array.from(r.descriptor),
          score: r.detection.score,
          larguraRelativa: r.detection.box.width / mensagem.width,
        }
    }
    return { descritor: null }
  } finally {
    entrada.dispose()
  }
}

let pronto = null

self.onmessage = async (e) => {
  const mensagem = e.data
  try {
    if (!pronto) pronto = iniciar()
    await pronto
    const resposta = mensagem.tipo === 'detectar' ? await detectar(mensagem) : {}
    self.postMessage({ id: mensagem.id, ok: true, ...resposta })
  } catch (erro) {
    pronto = null
    self.postMessage({ id: mensagem.id, ok: false, erro: String((erro && erro.message) || erro) })
  }
}
