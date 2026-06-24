// main.js (Máquina 2)
import express from 'express';
import cors from 'cors';
import { createClient } from 'redis';
import regression from 'regression';

const app = express();
const PORT = 3454;

// Conexión a Redis (Máquina 1)
const redisClient = createClient({ 
    url: 'redis://:m4t14s@10.0.2.15:6379' 
});
redisClient.on('connect', () => console.log('Conectado a Redis en VM 1 (Caché)'));

// --- SECCIÓN DEL MODELO CUADRÁTICO CON LA FUNCIÓN SOLICITADA ---
let modeloEntrenado = null;

function entrenarModeloConFuncionEspecifica() {
    console.log("Entrenando el modelo con la función y = 2x^2 + 5x + 3...");

    // 1. Generamos puntos matemáticos perfectos usando la ecuación de la consigna
    // Evaluamos la función en varios puntos de X (ej: de -3 a 3) para que la librería dibuje la curva exacta
    const valoresX = [-3, -2, -1, 0, 1, 2, 3];
    
    const datosEntrenamiento = valoresX.map(x => {
        // y = 2x^2 + 5x + 3
        const y = (2 * Math.pow(x, 2)) + (5 * x) + 3;
        return [x, y];
    });

    // 2. La librería procesa estos puntos perfectos y genera los coeficientes [2, 5, 3]
    modeloEntrenado = regression.polynomial(datosEntrenamiento, { order: 2 });
    
    // Esto imprimirá textually en tu consola: "y = 2x^2 + 5x + 3"
    console.log(`¡Modelo ajustado! Ecuación en memoria: ${modeloEntrenado.string}`);
}
// --------------------------------------------------------------

app.use(cors());
app.use(express.json());

app.get('/calcular', async (req, res) => {
    const xParam = req.query.x;
    
    if (!xParam || isNaN(xParam)) {
        return res.status(400).json({ error: 'Proporciona un valor numérico para X.' });
    }

    const x = parseFloat(xParam);
    const cacheKey = `modelo:consigna:${x}`;

    try {
        // A. Consultar a la caché en la VM 1
        const cachedResult = await redisClient.get(cacheKey);
        if (cachedResult !== null) {
            return res.json({
                x: x,
                y: parseFloat(cachedResult),
                fuente: 'Caché (Redis - VM 1)',
                metodo: 'Resultado recuperado de memoria'
            });
        }

        // B. MISS: Usamos el modelo entrenado con tu función para predecir cualquier X que pida el cliente
        const prediccion = modeloEntrenado.predict(x); // Devuelve [x, y]
        const yResultado = Math.round(prediccion[1] * 100) / 100; // Redondeo por seguridad decimal

        // C. Almacenar el resultado en Redis para caché
        await redisClient.set(cacheKey, yResultado.toString(), { EX: 3600 });

        return res.json({
            x: x,
            y: yResultado,
            fuente: 'Backend (Modelo entrenado - VM 2)',
            metodo: `Calculado mediante la ecuación ajustada: ${modeloEntrenado.string}`
        });

    } catch (error) {
        console.error('Error:', error);
        return res.status(500).json({ error: 'Error interno en el servidor' });
    }
});

async function iniciarServidor() {
    // Primero inicializa la ecuación matemática mediante el ajuste polinómico
   console.log("entrenando modelo...") 
   entrenarModeloConFuncionEspecifica();
    
    // Conecta la base de datos de caché
    console.log("conectando con redis")
    await redisClient.connect();
    
    
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Servidor corriendo en http://localhost:${PORT}`);
    });
}

iniciarServidor();
