
const { startConnection } = require('../bot/connection');

const sessions = new Map();
const pendingSessions = new Map();
const sessionStates = new Map();

async function crearSesion(numero, callbacks = {}) {
    numero = String(numero).replace(/\D/g, '');

    if (!/^\d{8,15}$/.test(numero)) {
        throw new Error('Número de WhatsApp no válido.');
    }

    // Si existe una sesión conectada, reutilizarla.
    const estadoActual = sessionStates.get(numero);

    if (
        sessions.has(numero) &&
        estadoActual?.estado === 'vinculado'
    ) {
        return sessions.get(numero);
    }

    // Evitar solicitudes simultáneas para el mismo número.
    if (pendingSessions.has(numero)) {
        return pendingSessions.get(numero);
    }

    const proceso = (async () => {
        sessionStates.set(numero, {
            estado: 'iniciando',
            codigo: null,
            error: null
        });

        try {
            const sock = await startConnection(numero, {
                onCode(codigo) {
                    const actual = sessionStates.get(numero) || {};

                    sessionStates.set(numero, {
                        ...actual,
                        codigo,
                        estado: 'esperando_confirmacion',
                        error: null
                    });

                    if (callbacks.onCode) {
                        callbacks.onCode(codigo);
                    }
                },

                onStatus(data) {
                    const actual = sessionStates.get(numero) || {};

                    sessionStates.set(numero, {
                        ...actual,
                        ...data
                    });

                    if (callbacks.onStatus) {
                        callbacks.onStatus(data);
                    }
                },

                onSocket(nuevoSocket) {
                    sessions.set(numero, nuevoSocket);
                }
            });

            sessions.set(numero, sock);

            return sock;

        } catch (error) {
            sessionStates.set(numero, {
                estado: 'error',
                codigo: null,
                error: error.message
            });

            throw error;
        }
    })();

    pendingSessions.set(numero, proceso);

    try {
        return await proceso;
    } finally {
        pendingSessions.delete(numero);
    }
}

function listarSesiones() {
    return [...sessions.keys()];
}

function getSesion(numero) {
    return sessions.get(numero);
}

function getEstadoSesion(numero) {
    return sessionStates.get(numero) || {
        estado: 'no_iniciada',
        codigo: null,
        error: null
    };
}

function actualizarEstado(numero, datos) {
    const actual = sessionStates.get(numero) || {};

    sessionStates.set(numero, {
        ...actual,
        ...datos
    });
}

module.exports = {
    crearSesion,
    listarSesiones,
    getSesion,
    getEstadoSesion,
    actualizarEstado,
    sessions,
    sessionStates,
    pendingSessions
};
                             
