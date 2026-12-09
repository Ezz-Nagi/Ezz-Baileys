<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=25D366&height=160&section=header&text=Ezz%20Baileys%20v1.3&fontSize=42&fontAlignY=35&desc=WhatsApp%20Multi-Device%20API&descAlignY=55&animation=fadeIn&fontColor=ffffff" width="100%"/>

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=700&size=26&duration=3000&pause=700&color=25D366&center=true&vCenter=true&width=560&lines=Ezz+Baileys+v1.3;Audio+Stickers+%C2%B7+View-Once+%C2%B7+Calls;Polls+%C2%B7+Events+%C2%B7+Hardening" alt="typing" />

<br/>

<img src="media/ezz.jpg" width="128" height="128" alt="Ezz" />

<br/>

[![version](https://img.shields.io/badge/Ezz%20Baileys-v1.3.0-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](#)
[![license](https://img.shields.io/badge/license-MIT-0A66C2?style=for-the-badge)](#)
[![node](https://img.shields.io/badge/node-%3E%3D18-339933?style=for-the-badge&logo=node.js&logoColor=white)](#)
[![ffmpeg](https://img.shields.io/badge/ffmpeg-system-orange?style=for-the-badge&logo=ffmpeg&logoColor=white)](#)

<img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Frepos%2FEzz-Nagi%2FEzz-Baileys&query=%24.stargazers_count&suffix=%20stars&style=flat-square&label=GitHub&color=25D366" alt="stars"/>
<img src="https://img.shields.io/badge/status-stable-brightgreen?style=flat-square"/>
<img src="https://img.shields.io/badge/MD-ready-25D366?style=flat-square"/>

</div>

---

## Qué es

**Ezz Baileys v1.3** es una API Multi-Device de WhatsApp hecha para bots: builders, view-once real, stickers con sonido, eventos/RSVP, encuestas con plazo, llamadas con audio, cipher opt-in y hardening.

Los módulos Ezz van **desactivados por defecto** hasta que el bot los active.

---

## Instalación

```bash
npm install ezz-baileys
```

O en el `package.json` del bot:

```json
{
  "dependencies": {
    "ezz-baileys": "github:Ezz-Nagi/Ezz-Baileys"
  }
}
```

### FFmpeg (sistema)

Audio-stickers y conversiones usan el **ffmpeg del sistema** (no se descarga ningún binario estático).

| Plataforma | Ejemplo |
|------------|---------|
| Debian/Ubuntu | `sudo apt install ffmpeg` |
| Termux | `pkg install ffmpeg` |
| macOS | `brew install ffmpeg` |
| Windows | instala ffmpeg y añádelo al PATH |

Opcional: `export FFMPEG_PATH=/ruta/a/ffmpeg`

El `postinstall` solo **comprueba** que exista; no falla la instalación si falta.

Opcionales útiles: `sharp`, `node-webpmux`, `jimp`, `link-preview-js`.

---

## Inicio rápido

```js
import makeWASocket, {
  useMultiFileAuthState,
  ezzFetchWaWebVersion,
  ezzRecommendedBrowser,
  ezzEnsureAudioStickerProto,
} from "ezz-baileys";

const { state, saveCreds } = await useMultiFileAuthState("auth");
const version = await ezzFetchWaWebVersion().catch(() => undefined);

const sock = makeWASocket({
  auth: state,
  version: version?.version,
  browser: ezzRecommendedBrowser(), // Android → view-once media
  printQRInTerminal: true,
});

sock.ev.on("creds.update", saveCreds);
await ezzEnsureAudioStickerProto();
```

**Pairing code:**

```js
const code = await sock.requestPairingCode("54911xxxxxxxx");
console.log("Código:", code);
```

---

## Diferencias

| Capacidad | Oficial | Otros | **Ezz v1.3** |
|-----------|:-------:|:-----:|:------------:|
| View-once media + texto | limitado | variable | **sí** |
| Audio stickers | no | raro | **sí** |
| Polls deadline / ocultos | básico | variable | **sí** |
| Eventos + RSVP | básico | variable | **sí** |
| Llamadas + audio | parcial | variable | **sí** |
| Versión = WhatsApp Web | a veces fija | copia | **sw.js** |
| Cipher TTL 10s | no | malware | **opt-in** |
| Módulos WeakMap | — | — | **sí** |

---

## Módulos

<details>
<summary><b>Audio stickers</b></summary>

```js
import { ezzSendAudioSticker, ezzSendAudioStickerFromVideo } from "ezz-baileys";

await ezzSendAudioSticker(sock, jid, {
  visualBuffer: imgBuf,
  visualKind: "image",
  audioBuffer: audioBuf,
  audioExtension: "ogg",
  packname: "Mi Pack",
  author: "Ezz",
});
```
</details>

<details>
<summary><b>View-once</b></summary>

```js
import { ezzAttachMessageStore, ezzResolveViewOnce, ezzViewOnceText } from "ezz-baileys";

ezzAttachMessageStore(sock);
const media = await ezzResolveViewOnce(sock, quotedMsg);
await sock.sendMessage(jid, ezzViewOnceText("solo una vez"));
```
</details>

<details>
<summary><b>Polls & eventos</b></summary>

```js
import { ezzPollWithDeadline, ezzAnonymousPoll, ezzEvent } from "ezz-baileys";

await sock.sendMessage(jid, ezzPollWithDeadline("¿Salimos?", ["Sí", "No"], 3600_000, { hideVoter: true }));
await sock.sendMessage(jid, ezzEvent({ name: "Reunión", startDate: new Date(Date.now() + 864e5) }));
```
</details>

<details>
<summary><b>Grupos · ubicación · usernames · canales</b></summary>

```js
import {
  ezzGroup, ezzRichGroupDescription,
  ezzSendLocation, ezzSendLocationRequest,
  ezzResolveUsername, ezzGetChannelPostInsights,
} from "ezz-baileys";

const g = ezzGroup(sock);
await g.updateRichDescription(gid, { title: "Soporte", rules: ["Respeto"] });
await ezzSendLocation(sock, jid, -34.6, -58.4, { name: "CABA" });
```
</details>

<details>
<summary><b>Llamadas + cipher (opt-in)</b></summary>

```js
import { ezzStartCallWithAudio } from "ezz-baileys";
await ezzStartCallWithAudio(sock, jid, "./track.mp3");
```

Cipher: captura pre/post decrypt, solo RAM, TTL 10s. No toca creds. Uso avanzado bajo tu responsabilidad.
</details>

---

## Arquitectura

```text
lib/
├── Socket/   conexión · envío · recepción · grupos · newsletter
├── Utils/    media · browser · helpers
├── Ezz/      módulos opt-in
└── WAProto/  protobuf
```

Flags por socket con **WeakMap** (sin estado global compartido).

---

## Requisitos

| Componente | Notas |
|------------|--------|
| Node.js | ≥ 18 |
| **ffmpeg** | del sistema (PATH o `FFMPEG_PATH`) |
| sharp / jimp | opcionales |

---

## Licencia

MIT · **Ezz Baileys v1.3** · por **Ezz**  
Libertad de uso mientras no sea con fines dañinos. Uso bajo tu responsabilidad.

---

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=25D366&height=100&section=footer&animation=fadeIn"/>

<img src="https://img.shields.io/badge/Ezz-Baileys%20v1.3-25D366?style=for-the-badge"/>
<img src="https://img.shields.io/badge/Hecho_con-❤-ff69b4?style=for-the-badge"/>

</div>
