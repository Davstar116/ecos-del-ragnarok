import React from 'react';

export default function Rules({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-screen p-4 max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="btn-ghost text-sm px-3 py-1.5">
          ← Volver
        </button>
        <h1 className="font-epic text-xl sm:text-2xl font-bold text-white">Reglas Rápidas (Balance v2.1)</h1>
        <div className="w-16" />
      </div>

      <div className="panel p-5 space-y-4 text-sm text-slate-300 leading-relaxed">
        <section>
          <h2 className="font-epic text-base font-bold text-sky-300">1. Objetivo y Tablero 4×5</h2>
          <p className="mt-1">
            Todos contra todos (<strong>Último en Pie</strong>, sin alianzas). Tu <strong>Núcleo</strong> (Carta de Clase) inicia fijo en <strong>(F4, C3)</strong>. Si tu Núcleo acumula fichas de daño iguales a su <strong>VID</strong>, quedas eliminado. En Solitario ganas al recolectar 5 Trofeos.
          </p>
        </section>

        <section>
          <h2 className="font-epic text-base font-bold text-sky-300">2. Red Rúnica, Enlaces y Resonancia (✦)</h2>
          <p className="mt-1">
            Dos cartas ortogonalmente adyacentes forman un <strong>Enlace Rúnico</strong> si sus esferas enfrentadas son del mismo color (Roja, Azul, Verde, Amarilla) o si alguna es <strong>Prismática</strong>. Una carta está <strong>Conectada al Núcleo</strong> si existe una cadena de enlaces desde (F4, C3). Alcanza <strong>Resonancia Total (✦)</strong> cuando todos sus bordes con runa están enlazados simultáneamente.
          </p>
        </section>

        <section>
          <h2 className="font-epic text-base font-bold text-sky-300">3. Turno y Sacrificios</h2>
          <ul className="list-disc pl-5 mt-1 space-y-1">
            <li><strong>Cosecha:</strong> Enderezas tus cartas y robas hasta tener <strong>8 cartas</strong> en mano (mano inicial 4; turno 1 robas hasta 8).</li>
            <li><strong>Despliegue (◯):</strong> Para bajar una carta de coste <em>C</em>, sacrificas <em>C</em> cartas adicionales de tu mano al cementerio. Entra agotada y dispara su efecto <strong>◯</strong>.</li>
            <li><strong>Reforjar:</strong> Reemplazar una casilla ocupada cuesta +1 sacrificio extra (gratis para el <em>Herrero Enano</em>).</li>
            <li><strong>Límite de Eco:</strong> Una carta solo puede reactivar su Despliegue por Eco 1 vez por turno.</li>
          </ul>
        </section>

        <section>
          <h2 className="font-epic text-base font-bold text-sky-300">4. Combate DUR / VID y Columna C3</h2>
          <p className="mt-1">
            El daño a un mismo objetivo se acumula durante el turno. Cada múltiplo de su <strong>DUR</strong> efectiva coloca <strong>1 ficha de daño</strong>. Al final del turno se limpia el daño residual. Cuando <code>fichas ≥ VID</code>, la carta muere.
          </p>
          <p className="mt-1">
            Las cartas en <strong>C3</strong> (F1, F2, F3) protegen al Núcleo. Los ataques <strong>Físicos</strong> golpean la Vanguardia de una columna; <strong>Distancia</strong> y <strong>Mágico</strong> pueden saltar filas; <strong>Perforación</strong> ignora 1 guardia en C3; <strong>Resguardo X</strong> reduce en X el daño Mágico recibido.
          </p>
        </section>

        <section>
          <h2 className="font-epic text-base font-bold text-sky-300">5. Bestias, Trofeos y Cataclismo (Opción B)</h2>
          <p className="mt-1">
            Al derrotar a la Bestia activa, la volteas a su cara de <strong>Trofeo</strong>, la colocas gratis en tu red 4×5 y <strong>se revela inmediatamente la siguiente Bestia</strong>. En 4 jugadores todas las Bestias entran con <strong>+1 VID</strong>. Al final de la ronda (antes de volver al Portador del Cuerno), la Bestia viva dispara <strong>1 vez</strong> su Cataclismo y se resuelve el Veneno (2 daño directo).
          </p>
        </section>
      </div>
    </div>
  );
}

