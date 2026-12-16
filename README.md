m# Sistema de Información del Área de Archivo – Colegio Los Samanes

Plataforma web centralizada desarrollada a partir de los documentos de referencia del **Proyecto de Trabajo 2027 – Modernización y Fortalecimiento del Sistema de Información del Área de Archivo** y la especificación de requisitos funcionales (**RF01–RF35**).

## Ejecución del sistema

1. Instalar dependencias (si aún no se han instalado):
   ```bash
   npm install
   ```
2. Compilar la interfaz web:
   ```bash
   npm run build
   ```
3. Iniciar el servidor:
   ```bash
   npm start
   ```
4. Abrir en el navegador: **http://localhost:3000**

Para desarrollo con recarga automática del frontend:
```bash
npm run dev:server
# En otra terminal:
npm run dev:client
```

## Credenciales iniciales (entorno local)

- **Archivista** (`Kerly del Mar Rodríguez – Encargada del Área de Archivo`):
  - Usuario: `archivista`
  - Contraseña: `Archivo2027*`
- **Administrador** (`Luz Elena Castaño Mejía – Jefe – Administración`):
  - Usuario: `admin`
  - Contraseña: `Admin2027*`

> Recomendación: Cambie las contraseñas o gestione las cuentas en el módulo **Catálogos y Permisos** antes de pasar a producción.

## Almacenamiento de datos

- Base de datos SQLite centralizada: `data/archivo.db`
- Archivos PDF de vida estudiantil cargados: `uploads/pdfs/`
- Copias de seguridad descargables directamente desde **Reportes y Estadísticas → Copia de seguridad (.db)**.
