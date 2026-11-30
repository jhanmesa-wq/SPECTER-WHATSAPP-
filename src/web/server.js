const express = require('express');
const path = require('path');
const { crearSesion, listarSesiones } = require('../sessions/manager');

function startWeb() {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '../../public')));

  let codigos = {}; // numero -> codigo

  app.post('/vincular', async (req, res) => {
    const { numero } = req.body;
    if (!numero) return res.json({ error: 'Falta numero' });
    await crearSesion(numero, (code) => { codigos[numero] = code; });
    res.json({ ok: true, mensaje: 'Esperando codigo...' });
  });

  app.get('/codigo/:numero', (req, res) => {
    res.json({ codigo: codigos[req.params.numero] || null });
  });

  app.get('/sesiones', (req, res) => {
    res.json({ sesiones: listarSesiones() });
  });

  app.listen(process.env.PORT || 3000, () => console.log('Web lista'));
}

module.exports = { startWeb };
