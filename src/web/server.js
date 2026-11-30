
const express = require('express');
const path = require('path');
const crypto = require('crypto');

const {
    crearSesion,
    listarSesiones,
    getEstadoSesion
} = require('../sessions/manager');

function startWeb() {
    const app = express();

    app.disable('x-powered-by');

    app.use(express.json({
        limit: '10kb'
    }));

    // La página principal se sirve desde public/index.html.
    app.use(express.static(
        path.join(__dirname, '../../public')
    ));

    const accessTokens = new Map();
    const attempts = new Map();

    // SOLICITAR UNA SOLA VINCULACIÓN.
    app.post('/vincular', async (req, res) => {
        const numero = String(req.body?.numero || '')
            .replace(/\D/g, '');

        if (!/^\d{8,15}$/.test(numero)) {
            return res.status(400).json({
                ok: false,
                error: 'Introduce un número válido con código de país.'
            });
        }

        const estado = getEstadoSesion(numero);

        // No crear otra solicitud si ya está en proceso.
        if (
            [
                'iniciando',
                'solicitando_codigo',
                'esperando_confirmacion',
                'reconectando',
                'vinculado'
            ].includes(estado.estado)
        ) {
            const tokenExistente = accessTokens.get(numero);

            if (tokenExistente) {
                return res.status(200).json({
                    ok: true,
                    token: tokenExistente,
                    mensaje: 'Ya existe una solicitud para este número.'
                });
            }

            return res.status(409).json({
                ok: false,
                error: 'Este número ya tiene una sesión activa.'
            });
        }

        const ultimoIntento = attempts.get(numero) || 0;

        if (Date.now() - ultimoIntento < 15000) {
            return res.status(429).json({
                ok: false,
                error: 'Espera 15 segundos antes de volver a intentarlo.'
            });
        }

        attempts.set(numero, Date.now());

        const token = crypto.randomBytes(32).toString('hex');

        accessTokens.set(numero, token);

        try {
            await crearSesion(numero);

            return res.status(202).json({
                ok: true,
                token,
                mensaje: 'Solicitud iniciada correctamente.'
            });

        } catch (error) {
            accessTokens.delete(numero);

            console.error(
                'Error iniciando vinculación:',
                error.message
            );

            return res.status(500).json({
                ok: false,
                error: 'No se pudo iniciar la vinculación.'
            });
        }
    });

    // CONSULTAR CÓDIGO Y ESTADO.
    // IMPORTANTE: ESTA RUTA NO GENERA CÓDIGOS.
    app.get('/codigo/:numero', (req, res) => {
        const numero = String(req.params.numero || '')
            .replace(/\D/g, '');

        const token = String(req.query.token || '');
        const esperado = accessTokens.get(numero);

        if (
            !esperado ||
            !token ||
            token.length !== esperado.length ||
            !crypto.timingSafeEqual(
                Buffer.from(token),
                Buffer.from(esperado)
            )
        ) {
            return res.status(403).json({
                error: 'Acceso no autorizado.'
            });
        }

        const estado = getEstadoSesion(numero);

        res.set('Cache-Control', 'no-store');

        return res.json({
            codigo: estado.codigo || null,
            estado: estado.estado,
            vinculado: estado.estado === 'vinculado',
            error: estado.error || null
        });
    });

    // LISTADO DE SESIONES.
    app.get('/sesiones', (req, res) => {
        return res.json({
            sesiones: listarSesiones()
        });
    });

    const PORT = process.env.PORT || 3000;

    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Web lista en puerto ${PORT}`);
    });
}

module.exports = { startWeb };
          
