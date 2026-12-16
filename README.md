# AgroTrace

A prototype that estimates spoilage risk for surplus produce and matches it with a nearby food bank.

## Features
- Dashboard with spoilage risk, time left and alerts
- Risk estimate from crop, temperature, humidity and hours since harvest
- Surplus declaration, matched by distance and capacity
- Blocks pickup when the estimated shelf life is over or too short for the trip
- Food bank view to accept or reject requests; rejected requests move to another food bank
- Pickup history: Declared, Accepted, Picked up, Delivered
- Works offline after the first visit (on localhost or HTTPS)

## Run
```
cd Frontend
python -m http.server 8000
```
Open http://localhost:8000

## Test
Requires Node.js.
```
node --test tests/risk.test.js tests/match.test.js
```

## How risk is estimated
Shelf life and ideal storage conditions come from the
[FAO storage table](https://www.fao.org/4/y4893e/y4893e06.htm), using the lower end of each storage life.

These values are **our assumptions** and are not yet validated:
- Spoilage speeds up 2.5 times for every 10 °C above the ideal range
- Each humidity point below ideal adds 2% to spoilage speed
- Temperature below the ideal range speeds spoilage 1.5 times
- A batch with 72 hours left is shown as 50% risk

## Limitations
- Sample data only; food bank capacities and positions are placeholders, not real data
- Coordinates are approximate; distance is straight-line and travel time is a rough estimate
- Supports four crops and four pickup locations
- No backend or login; data stays in one browser
- Assumes a batch has stayed at the same temperature and humidity since harvest
- No chemical or lab testing. The receiver must do the final food-safety check.

## Planned
- Backend and database
- IoT temperature and humidity sensors
- LLM-based parsing of donation messages
- Route optimisation
- Evaluation against a manual baseline

## Project structure
```
Documentation/   Abstract, literature survey, presentation
Frontend/        Web app (HTML, CSS, JavaScript)
tests/           Tests for risk and matching
```