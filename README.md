# Acordes y Letras — Aplicación Full-Stack para Músicos

[![Angular](https://img.shields.io/badge/Angular-22.1-DD0031?logo=angular&logoColor=white)](https://angular.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)](https://python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)](https://sqlite.org/)

> **Una aplicación web completa para músicos** — gestiona canciones con acordes y letras, practica con un metrónomo profesional y produce audio en un DAW (Digital Audio Workstation) basado en navegador.

---

## ✨ Características

### 🎵 Gestión de Canciones
| Función | Descripción |
|---------|-------------|
| **Visualizador** | Visualiza canciones con 6 paneles (**Práctico**, **Solo letra**, **Solo acordes** y sus versiones **Completo** con estructura y repeticiones `xN`), transposición en tiempo real, apertura directa desde Repertorio (`/visualizador/:id`) e integración con metrónomo |
| **Modificar** | Crea y edita canciones (solo bandleader) con metadatos completos (título, artista, tonalidad, tempo, compás, estructura y enlace de YouTube opcional) |
| **Importar/Exportar** | Importa desde archivos `.txt`; exporta a TXT o PDF por panel (`Nombre_Panel_Tonalidad.pdf`) |
| **Integración YouTube** | Reproductor incrustado (`youtube-nocookie.com`) en solo lectura a partir del enlace guardado por canción |
| **Auto-transposición** | Transpone acordes instantáneamente a cualquier tonalidad con preferencia de alteraciones (♯/♭) |

### ⏱ Metrónomo
- **Temporización precisa** mediante Web Audio API
- **Tempo configurable** (20–300 BPM)
- **Compases** desde 1/4 hasta 12/4
- **Subdivisiones**: negra, corchea, tresillo, semicorchea
- **Tiempos acentuados** con feedback visual
- **Control de volumen** y atajos de teclado

### 🎛 Digital Audio Workstation (DAW)
| Capacidad | Detalles |
|------------|---------|
| **Línea de tiempo multi-pista** | Pistas de audio ilimitadas con renderizado de forma de onda |
| **Edición de clips** | Arrastrar para mover, bordes para recortar, doble clic para resetear |
| **Controles por pista** | Volumen (fader dB), Pan (L/R), Mute, Solo, Color |
| **Cambio de tono (Pitch shifting)** | Transposición global o por pista (−24 a +24 semitonos) con presets de calidad |
| **Motor de reproducción** | Web Audio API con medición en tiempo real |
| **Zoom y scroll** | Navegación fluida en la línea de tiempo, seguimiento del playhead |
| **Importación de audio** | Carga local de WAV/MP3/FLAC/OGG/M4A; la API de subida valida MIME, magic bytes y tamaño (máx. 50 MB) |
| **Persistencia** | Guardado manual (`💾 Guardar` o `Ctrl+S`) y **autoguardado** de proyectos vía API: audio original por pista, volumen, paneo, mute/solo, recortes, color y pitch. Los cambios sin guardar y la hora del último guardado se indican en la barra superior |
| **Deshacer / rehacer** | Historial de hasta 50 pasos con `Ctrl+Z`, `Ctrl+Shift+Z` o `Ctrl+Y` y botones ↶ ↷. Los cambios rápidos del mismo gesto (arrastrar un fader, mover o recortar un clip) se agrupan en un solo paso |
| **Recuperación** | Si el autoguardado falla, reintenta con backoff (5 s → 60 s) sin bloquear la edición. Al volver a entrar se ofrece recuperar la última sesión guardada mediante un marcador local (`daw:last-project`) |

### 🎤 Gestión de Bandas (solo bandleader)
| Función | Descripción |
|---------|-------------|
| **Plantilla y Usuarios** | Gestión de usuarios y accesos (nombre con espacios permitido, correo obligatorio y roles `bandleader` / `user`) junto con la matriz de músicos × instrumentos |
| **Instrumentos dinámicos** | Columnas de instrumento ampliables desde la propia matriz; arranca con Piano, Guitarra eléctrica, Guitarra acústica, Bajo, Voz principal y Coro |
| **Fechas, lugar y canciones** | Crea eventos con nombre, fecha, hora, lugar opcional y repertorio de canciones con buscador en tiempo real; asigna usuarios registrados por instrumento y marca confirmaciones (`Pendiente` / `Confirmado` / `No asiste`) |
| **Suplencias** | Sección «Pendientes de suplencia» cuando un músico no puede asistir: envía solicitud dentro de la app y por correo con botones **Aceptar / Rechazar**, permite reintentar correo si falla o cancelar el instrumento en la fecha |
| **Convocatorias por correo** | Vista previa de un correo individual por músico (nombre, evento, fecha, hora e instrumento) y envío manual con confirmación |
| **Modo simulación** | Sin credenciales SMTP los correos se registran en la consola del servidor; con `EMAIL_MODE=smtp` o `brevo` se envían |

### 📅 Agenda (solo lectura)
- **Vista para toda la banda**: el bandleader ve todas las fechas y cada usuario normal ve únicamente las fechas donde está asignado
- **Detalle completo**: fecha, hora, lugar, contador de confirmados (`X/Y confirmados`), etiquetas de estado (`Confirmado`, `Pendiente`, `No asiste`, `Cambio`, `Cancelado`) y buscador de canciones con apertura directa en el Visualizador

### 🔐 Autenticación y Seguridad
- **Auth basada en JWT** (HS256) con inicio de sesión por nombre de usuario (permite espacios y normalización sin distinguir mayúsculas)
- **Hash de contraseñas con bcrypt** y control de roles (`bandleader` / `user`)
- **Rutas API protegidas** con inyección de dependencias (`get_current_user` y `require_bandleader`)
- **Provisionamiento de admin** mediante variables de entorno
- **Política CORS** restringida a orígenes configurados
- **Validación de subida de archivos** (MIME + magic bytes + límites de tamaño)

---

## 🏗 Arquitectura

```
├── client/                    # Frontend Angular 22
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/          # Servicios compartidos (Metronome, Auth guard)
│   │   │   ├── features/      # Módulos de funcionalidades
│   │   │   │   ├── agenda/    # Agenda de fechas (solo lectura)
│   │   │   │   ├── auth/      # Página de login
│   │   │   │   ├── bands/     # Gestión de Bandas, usuarios y suplencias
│   │   │   │   ├── daw/       # Componentes y servicios del DAW
│   │   │   │   ├── home/      # Página de inicio
│   │   │   │   ├── metronome/ # Página del metrónomo
│   │   │   │   └── songs/     # Visualizador (6 paneles) y Modificar
│   │   │   ├── layout/        # Menú, shell
│   │   │   └── app.routes.ts  # Definición de rutas (lazy-loaded)
│   │   ├── assets/            # Assets estáticos, scripts integrados
│   │   └── styles.scss        # SCSS global
│   └── proxy.conf.json        # Proxy dev /api → localhost:8000
│
└── server/                    # Backend FastAPI
    ├── main.py                # App FastAPI, handlers de error, CORS y routers
    ├── models.py              # Modelos SQLAlchemy (Song, DawProject, DawTrack, User)
    ├── database.py            # Engine, sesión, Base
    ├── auth.py                # JWT, bcrypt, provisionamiento de usuarios
    ├── dependencies.py        # Sesión BD, usuario actual
    ├── email_service.py       # Renderizado y envío/simulación de convocatorias
    ├── routers/
    │   ├── auth.py            # /api/auth/token
    │   ├── songs.py           # /api/songs CRUD
    │   ├── daw.py             # /api/daw proyectos, pistas, audio
    │   └── bands.py           # /api/bands músicos, instrumentos, fechas, correos
    ├── schemas/               # Modelos Pydantic request/response
    ├── migrations/            # Helpers de migración de esquema
    ├── audio_uploads/         # Archivos de audio almacenados (gitignored)
    ├── songs.db               # Base de datos SQLite (gitignored)
    └── requirements.txt       # Dependencias Python
```

---

## 🚀 Inicio Rápido

### Prerrequisitos
- **Node.js** ≥ 20 (22 LTS recomendado)
- **Python** ≥ 3.13
- **npm** ≥ 10

### 1. Clonar y Configurar

```bash
git clone https://github.com/tu-usuario/acordes-y-letras.git
cd acordes-y-letras
```

#### Entorno Backend
```bash
cd server
# Copia la plantilla y completa los valores:
cp .env.example .env
#   SECRET_KEY=<string aleatorio de 32+ caracteres>
#   ADMIN_PASSWORD=<contraseña robusta>
#   ALLOWED_ORIGINS=http://localhost:4200
#   UPLOAD_DIR=./audio_uploads
#   MAX_UPLOAD_SIZE=52428800
#   EMAIL_MODE=preview
```

Genera un `SECRET_KEY` seguro con:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

#### Frontend (sin configuración extra para desarrollo)

### 2. Instalar Dependencias

```bash
# Backend
cd server
python -m venv venv
# Windows:
venv\Scripts\activate
# Unix/macOS:
source venv/bin/activate
pip install -r requirements.txt

# Frontend
cd ../client
npm install
```

### 3. Ejecutar Servidores de Desarrollo

**Terminal 1 — Backend** (puerto 8000)
```bash
cd server
# Asegúrate de que el venv esté activado
uvicorn main:app --reload
```

**Terminal 2 — Frontend** (puerto 4200)
```bash
cd client
ng serve
```

Abre <http://localhost:4200> → serás redirigido a `/login`.

**Admin por defecto** (desde `.env`):
- Usuario: `ADMIN` (o `ADMIN_USERNAME`)
- Contraseña: tu `ADMIN_PASSWORD`

---

## 🔧 Configuración

### Backend (.env)

| Variable | Requerida | Default | Descripción |
|----------|-----------|---------|-------------|
| `SECRET_KEY` | ✅ | — | ≥32 chars, usada para firmar JWT |
| `ADMIN_PASSWORD` | ✅ | — | Contraseña del usuario `bandleader` (`ADMIN`) |
| `ADMIN_USERNAME` | ❌ | `ADMIN` | Nombre de usuario `bandleader` |
| `ADMIN_EMAIL` | ❌ | `admin@example.test` | Email admin |
| `USER_USERNAME` | ❌ | `USER` | Nombre de usuario con rol estándar (`user`) |
| `USER_PASSWORD` | ❌ | — | Si se define, crea el usuario con acceso solo a Inicio, Canciones, Tempo y Estudio |
| `ALGORITHM` | ❌ | `HS256` | Algoritmo JWT |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | ❌ | `1440` | Vida del token en minutos (`1440` = 24 horas; `0` = sin caducidad) |
| `ALLOWED_ORIGINS` | ❌ | `http://localhost:4200` | Orígenes CORS (separados por coma) |
| `DATABASE_URL` | ❌ | `sqlite:///./songs.db` | URL SQLAlchemy (`postgresql+psycopg2://…` en producción) |
| `UPLOAD_DIR` | ❌ | `./audio_uploads` | Directorio de almacenamiento de audio |
| `MAX_UPLOAD_SIZE` | ❌ | `52428800` | Tamaño máx. de subida en bytes (50 MB) |
| `LOG_LEVEL` | ❌ | `INFO` | Nivel de logging (`DEBUG`, `INFO`, `WARNING`, `ERROR`) |
| `EMAIL_MODE` | ❌ | `preview` | `preview` (consola), `smtp` (SMTP directo) o `brevo` (API HTTPS, recomendado en Render) |
| `BREVO_API_KEY` | ❌ | — | API Key de Brevo (`xkeysib-...`) cuando `EMAIL_MODE=brevo` |
| `SMTP_HOST` | ❌ | — | Servidor SMTP (necesario con `EMAIL_MODE=smtp`) |
| `SMTP_PORT` | ❌ | `587` | Puerto SMTP |
| `SMTP_USERNAME` | ❌ | — | Usuario SMTP (opcional si el servidor no requiere auth) |
| `SMTP_PASSWORD` | ❌ | — | Contraseña o app password SMTP |
| `SMTP_FROM` | ❌ | `SMTP_USERNAME` | Remitente de las convocatorias |
| `SMTP_FROM_NAME` | ❌ | `Gestión de Bandas` | Nombre visible del remitente |
| `SMTP_USE_TLS` | ❌ | `true` | STARTTLS en el puerto indicado |
| `PUBLIC_BACKEND_URL` | ❌ | `http://localhost:8000` | URL pública del backend para los enlaces **Confirmo / No puedo** del correo |
| `SMTP_USE_SSL` | ❌ | `false` | Conexión SSL directa (p. ej. puerto 465) |

> **Correo de convocatorias:** con el modo `preview` (por defecto) el envío es una simulación: cada mensaje se escribe en el log del servidor y la interfaz lo indica. Para envíos reales define `EMAIL_MODE=smtp`, `SMTP_HOST` y `SMTP_FROM` (además de usuario/contraseña si tu proveedor los exige).

### Frontend (proxy.conf.json)
Redirige `/api/*` a `http://localhost:8000` durante `ng serve`.

---

## 📚 Referencia de API

### Autenticación
```
POST   /api/auth/token          # OAuth2 password flow (username/password, devuelve role)
GET    /api/auth/users          # Listar usuarios (bandleader)
POST   /api/auth/users          # Crear usuario (bandleader)
PUT    /api/auth/users/{id}     # Editar rol / estado / contraseña (bandleader)
DELETE /api/auth/users/{id}     # Eliminar usuario (bandleader)
```

### Estado
```
GET    /                        # Información de la API
GET    /health                  # Health check (público)
GET    /api/hello               # Endpoint de prueba (público)
```

### Canciones
```
POST   /api/songs/              # Crear canción
GET    /api/songs/              # Listar canciones (paginado)
GET    /api/songs/{id}          # Obtener canción
PUT    /api/songs/{id}          # Actualizar canción
DELETE /api/songs/{id}          # Eliminar canción
```

### Proyectos DAW
```
POST   /api/daw/projects/                       # Crear proyecto
GET    /api/daw/projects/                       # Listar proyectos
GET    /api/daw/projects/{id}                   # Obtener proyecto con pistas
PUT    /api/daw/projects/{id}                   # Actualizar proyecto (expected_version opcional)
DELETE /api/daw/projects/{id}                   # Eliminar proyecto
POST   /api/daw/projects/{id}/tracks/           # Añadir pista (multipart: audio + metadata)
GET    /api/daw/projects/{id}/tracks/           # Listar pistas
GET    /api/daw/tracks/{id}                     # Obtener pista
GET    /api/daw/tracks/{id}/audio               # Stream de archivo de audio
PUT    /api/daw/tracks/{id}                     # Actualizar pista (volumen, pan, etc.)
PUT    /api/daw/tracks/{id}/audio               # Reemplazar audio de pista
DELETE /api/daw/tracks/{id}                     # Eliminar pista
```

### Gestión de Bandas
```
GET    /api/bands/instruments/                          # Listar instrumentos (columnas)
POST   /api/bands/instruments/                          # Añadir instrumento
GET    /api/bands/musicians/                            # Listar músicos y sus instrumentos
POST   /api/bands/musicians/                            # Crear músico
PUT    /api/bands/musicians/{id}                        # Editar músico o sus instrumentos
DELETE /api/bands/musicians/{id}                        # Eliminar músico
GET    /api/bands/events/                               # Listar fechas
POST   /api/bands/events/                               # Crear fecha con puestos necesarios
GET    /api/bands/events/{id}                           # Obtener fecha y formación
PUT    /api/bands/events/{id}                           # Editar fecha o puestos
DELETE /api/bands/events/{id}                           # Eliminar fecha
PUT    /api/bands/events/{id}/assignments               # Confirmar formación (instrumento → músico)
GET    /api/bands/events/{id}/notifications/preview     # Vista previa de convocatorias
POST   /api/bands/events/{id}/notifications             # Enviar o simular convocatorias
GET    /api/bands/rsvp?token=...&response=...           # Respuesta pública (Confirmo / No puedo) desde el correo
```

> **Datos iniciales:** al arrancar con las tablas vacías se crean Juan (`juan@example.com`, correo editable) y los seis instrumentos por defecto. Las fechas guardan sus propios puestos, y cada notificación se genera en HTML estilizado con botones **Confirmo** y **No puedo**; las respuestas actualizan el estado en la formación y muestran un aviso de reemplazo si algún músico no puede asistir.

Todos los endpoints (excepto `/`, `/health`, `/api/hello`, `/api/auth/token` y `/api/bands/rsvp`) requieren `Authorization: Bearer <token>`. Los endpoints de escritura de canciones y gestión de bandas requieren el rol `bandleader`.

> **Persistencia del DAW:** se sube el audio **original** de cada pista (WAV/MP3 tal cual; otros formatos se recodifican a WAV) y el pitch se guarda aparte en `pitch_semitones`; al abrir un proyecto se descarga el original y se vuelve a renderizar el pitch en el navegador. Las pistas eliminadas de la sesión se borran en el servidor solo al guardar, para que descartar cambios no destruya audio.

> **Bloqueo optimista:** cada proyecto expone una `version` que se incrementa en cada guardado. El `PUT` acepta `expected_version` y responde **409 Conflict** si otra pestaña o equipo ya guardó una versión más reciente; el autoguardado se detiene y la interfaz ofrece «Recargar del servidor» (descarta lo local) o «Sobrescribir» (adopta la versión del servidor y sube la sesión actual). En bases de datos existentes la columna se añade con valor `1` al arrancar.

> **Autoguardado:** tras ~2,5 s sin cambios persistibles se guarda en silencio (el botón manual y `Ctrl+S` siguen disponibles). Si falla, se reintenta con backoff exponencial y el estado muestra «Sin conexión · reintentando»; nunca se abren alertas por un fallo de red. Al guardar se escribe el marcador `daw:last-project` en `localStorage` (solo `id`, nombre y fecha), que permite ofrecer «Recuperar» la última sesión al entrar de nuevo en el DAW. El marcador no duplica audio: los datos siguen en la base de datos y en `audio_uploads/`.

> **Deshacer/rehacer:** el historial vive en `DawService` como instantáneas ligeras (las pistas se copian superficialmente y los `AudioBuffer` se comparten por referencia), limitado a 50 pasos. Cubre añadir/eliminar pistas, volumen, paneo, mute/solo, nombre, color, recortes/movimiento de clips, tempo y nombre del proyecto. Deshacer marca la sesión como sucia, así que el autoguardado persiste el estado restaurado. Cambiar el pitch queda fuera del historial y lo vacía, porque sus instantáneas dejarían de coincidir con el audio renderizado. Si una pista restaurada ya se había borrado en el servidor, al guardar se vuelve a crear en lugar de fallar.

> **Nota:** las canciones no tienen `user_id`; el modelo actual es monousuario (solo se aprovisiona el admin). No hay aislamiento de datos entre usuarios.

---

## 🧪 Testing

```bash
# Tests unitarios frontend (Vitest, una sola ejecución)
cd client && npx ng test --watch=false

# Tests backend (pytest)
cd server && pytest -q
```

---

## 🏗 Build de Producción

```bash
# Frontend
cd client
ng build --configuration production
# Salida: client/dist/client/browser/

# Backend (ejemplo con uvicorn; añade gunicorn si lo necesitas)
cd server
uvicorn main:app --host 0.0.0.0 --port 8000
```

**Notas de despliegue:**
- Servir `dist/` de Angular vía Nginx o hosting estático
- Ejecutar FastAPI detrás de proxy reverso (Nginx, Traefik, Caddy)
- Usar PostgreSQL en producción definiendo `DATABASE_URL` (el driver `psycopg2-binary` ya está en `requirements.txt`)
- Configurar `SECRET_KEY` seguro, restringir `ALLOWED_ORIGINS`
- Apuntar `UPLOAD_DIR` a un volumen persistente
- Fijar `ACCESS_TOKEN_EXPIRE_MINUTES` a un valor positivo en producción

---

## 🛠 Flujo de Desarrollo

### Estilo de Código
- **Frontend**: Prettier (`npx prettier --write .`)
- **Backend**: Black + Ruff (añadir a `requirements.txt` si se desea)

### Git Hooks (recomendado)
```bash
# Instalar pre-commit
pip install pre-commit && pre-commit install
```

### Añadir una Funcionalidad
1. Backend: Añadir modelo → schema → router → registrar en `main.py`
2. Frontend: Generar componente (`ng g c features/...`) → añadir ruta → conectar servicio
3. Actualizar este README si es visible para el usuario

---

## 📁 Destacados de la Estructura del Proyecto

### Servicios Frontend (client/src/app)
| Servicio | Propósito |
|----------|-----------|
| `MetronomeService` | Scheduler Web Audio, compartido entre páginas |
| `SongService` | Cliente HTTP para `/api/songs` |
| `BandService` | Cliente HTTP de músicos, instrumentos, fechas y convocatorias |
| `DawService` | Estado + motor Web Audio del DAW |
| `DawProjectService` | Cliente HTTP de proyectos y pistas del DAW (multipart y descarga de audio) |
| `DawPitchService` | Pitch shifting offline (Rubber Band / custom) |
| `TransposeService` | Lógica de transposición de acordes en texto |
| `ExportService` | Generación TXT/PDF |
| `FileImportService` | Parseo de formato `.txt` de canciones |

### Módulos Backend (server/)
| Módulo | Responsabilidad |
|--------|-----------------|
| `auth.py` | Emisión/validación JWT, hash de contraseñas, bootstrap admin |
| `database.py` | Engine SQLAlchemy, factory de sesiones, base declarativa |
| `models.py` | Modelos ORM: `User`, `Song`, `DawProject`, `DawTrack`, `BandMusician`, `BandInstrument`, `BandEvent` |
| `email_service.py` | Plantillas de convocatoria y envío SMTP o simulación por consola |
| `routers/songs.py` | CRUD de canciones (modelo monousuario, sin ownership) |
| `routers/daw.py` | CRUD proyecto/pista, subida/stream de audio, limpieza |
| `routers/bands.py` | Matriz de músicos/instrumentos, fechas, formación y convocatorias |
| `schemas/daw.py` | Modelos Pydantic para contratos API del DAW |
| `schemas/bands.py` | Modelos Pydantic para contratos API de bandas |

---
