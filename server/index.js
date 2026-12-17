import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

// Cargar variables de entorno desde .env si existe (para configuración SMTP, etc.)
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch (err) {
    console.warn('[Config] No se pudo cargar .env:', err.message);
  }
}

import { formatDbError, initDatabase } from './baseDatos.js';
import authRoutes from './modulos/autenticacion/autenticacion.rutas.js';
import accessRequestRoutes from './modulos/autenticacion/solicitudes.rutas.js';
import catalogRoutes from './modulos/documental/catalogos.rutas.js';
import locationRoutes from './modulos/documental/ubicaciones.rutas.js';
import inventoryRoutes from './modulos/documental/inventario.rutas.js';
import documentRoutes from './modulos/documental/documentos.rutas.js';
import borrowerRoutes from './modulos/documental/responsables.rutas.js';
import loanRoutes from './modulos/documental/prestamos.rutas.js';
import studentRoutes from './modulos/documental/estudiantes.rutas.js';
import searchRoutes from './modulos/documental/busqueda.rutas.js';
import accountingRoutes from './modulos/contabilidad/contabilidad.rutas.js';
import historicalRoutes from './modulos/historicos/historicos.rutas.js';
import reportRoutes from './modulos/reportes/reportes.rutas.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// API Routes organized by domain module
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, system: 'Sistema de Información del Área de Archivo – Colegio Los Samanes' });
});

// Transversal: Auth, Users & Access Requests
app.use('/api/auth', authRoutes);
app.use('/api/access-requests', accessRequestRoutes);

// Módulo A: Gestión Documental
app.use('/api/catalogs', catalogRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/borrowers', borrowerRoutes);
app.use('/api/loans', loanRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/search', searchRoutes);

// Módulo B: Contabilidad
app.use('/api/accounting', accountingRoutes);

// Módulo C: Históricos y Trazabilidad
app.use('/api/historical', historicalRoutes);

// Reportes y Estadísticas
app.use('/api/reports', reportRoutes);

// Serve built React frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  const status = err?.code === 'ERR_SQLITE_ERROR' && String(err?.message).includes('locked') ? 503 : 500;
  res.status(status).json({ error: formatDbError(err) || 'Error interno del servidor.' });
});

app.listen(PORT, () => {
  console.log(`Sistema de Información del Área de Archivo – Colegio Los Samanes`);
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});
