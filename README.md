# Beach Spotter
### questa web app permette di monitorare il meteo, il vento e la temperatura nelle spiagge vicino a te o nei tuoi posti preferiti.
###### per configurarla avrai bisogno di incollare il link del tuo server MongoDB e la tua chiave di OpenWeather in "example.env", ed infine rinominare il file "example.env" in ".env".

## Backend

Avvio: `npm start` (porta 3001). Test: `npm test`. Le variabili d'ambiente sono descritte in `example.env`.

| Endpoint | Cosa fa | Protezione |
|---|---|---|
| `GET /beaches` | elenco delle spiagge (solo database) | limite generale |
| `GET /beaches/:id/meteo` | meteo attuale della spiaggia (OpenWeather, con cache) | limite più stretto: 30/min per IP |
| `GET /beaches/:id/previsioni` | previsioni dei prossimi 5 giorni, riassunte per giorno (cache 30 minuti) | limite più stretto: 30/min per IP |
| `POST /beaches` | aggiunge una spiaggia | password (`Authorization: Bearer …`) |
| `PATCH /beaches/:id` | modifica una spiaggia | password |
| `DELETE /beaches/:id` | cancella una spiaggia | password |
| `GET /stato` | stato del servizio e contatore delle chiamate a OpenWeather | – |

- **Password:** le operazioni di scrittura richiedono `WRITE_PASSWORD`; se è vuota sono disattivate.
- **Cache del meteo:** in memoria, per zona (coordinate arrotondate a 2 decimali, circa 1 km), valida 10 minuti
  per il meteo attuale e 30 minuti per le previsioni.
  Richieste simultanee per la stessa zona fanno partire una sola chiamata. Se OpenWeather risponde
  401 o 429, le chiamate vengono sospese per qualche minuto e, se disponibile, si mostra l'ultimo dato
  (fino a 6 ore) con un avviso.
- **Limiti del piano gratuito di OpenWeather** (meteo attuale e previsioni a 5 giorni): 60 chiamate/minuto, 1.000.000/mese.
  Il backend scrive nel log ogni chiamata con il conteggio del giorno, del mese e dell'ultimo minuto.
