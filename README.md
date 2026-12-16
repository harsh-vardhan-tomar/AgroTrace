# AgroTrace

A prototype that estimates spoilage risk for surplus produce and matches it with a nearby food bank.

## Features
- Dashboard with spoilage risk, time left and alerts
- Risk estimate from crop, temperature, humidity and hours since harvest
- Surplus declaration, matched by distance and capacity
- Blocks pickup when the estimated shelf life is over or too short for the trip
- Food bank view to accept or reject requests; rejected requests move to another food bank
- Pickup history: Declared, Accepted, Picked up, Delivered
- Express backend and SQLite database, so devices share the same data
- Separate logins for donors and food banks; passwords are stored as salted hashes
- Opens offline after the first visit (on localhost or HTTPS); saving needs the server

## Run
Requires Node.js 24 or newer.
```
npm install
npm run setup -- yourpassword
npm start
```
`setup` creates the food bank logins `robinhood`, `feedingindia`, `goonj` and `akshaya` with that password.
Donors create their own account on the login page.

Open http://localhost:3000. The database file `server/agrotrace-v2.db` is created on first run.

## Test
```
npm test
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
- No HTTPS, password reset or limit on login attempts; do not host it publicly yet
- Assumes a batch has stayed at the same temperature and humidity since harvest
- No chemical or lab testing. The receiver must do the final food-safety check.

## Planned
- HTTPS and login attempt limits
- IoT temperature and humidity sensors
- LLM-based parsing of donation messages
- Route optimisation
- Evaluation against a manual baseline

## Project structure
```
Documentation/   Abstract, literature survey, presentation
Frontend/        Web app (HTML, CSS, JavaScript)
server/          Backend API and database
tests/           Tests for risk, matching and the API
```