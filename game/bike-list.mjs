// Every motorcycle in the showroom. `model` is a file under glbs/, `fit` marks a
// download that needs resizing to the game's scale, `pose` seats the rider.
const bike = (id, name, model, type, pose, cc, hp, kg, maxSpd, accel, price, baseHz, fit = false, turn = 0) =>
  ({ id, name, model, type, pose, cc, hp, kg, maxSpd, accel, price, baseHz, fit, turn });

export const BIKES = [
  bike(0, "Apex 400R", "race-sport-bike", "Sport", "race-sport-bike", 399, 68, 168, 36, 17, 0, 36),
  bike(1, "Vortex Street", "street-motorcycle", "Street", "street-motorcycle", 650, 72, 190, 44, 21, 4500, 44),
  bike(2, "Phantom Tourer", "grand-touring-bike", "Touring", "grand-touring-bike", 1250, 136, 275, 52, 25, 14000, 52),
  bike(3, "Retro Cafe", "cafe-racer", "Classic", "cafe-racer", 650, 47, 198, 40, 20, 8000, 40),
  bike(4, "Classic Cafe", "classic-cafe-racer", "Classic", "classic-cafe-racer", 900, 65, 205, 42, 22, 11000, 42),
  bike(5, "City Moped", "motos/moped", "Scooter", "scooter", 50, 4, 85, 30, 12, 1500, 56),
  bike(6, "Metro Scooter", "motos/scooter", "Scooter", "scooter", 125, 11, 118, 34, 15, 3000, 52),
  bike(7, "Commuter 125", "bikes/commuter-125", "Street", "street-motorcycle", 125, 11, 129, 34, 15, 3500, 50, true),
  bike(8, "Metro Naked", "bikes/naked-800", "Street", "street-motorcycle", 800, 95, 190, 50, 25, 15000, 44, true),
  bike(9, "Vintage 500", "motos/vintage-motorcycle", "Classic", "cafe-racer", 500, 27, 195, 37, 17, 6000, 39),
  bike(10, "Dirt 250", "bikes/dirt-250", "Off-road", "dirt", 250, 42, 104, 38, 22, 5000, 46, true),
  bike(11, "Enduro 450", "motos/enduro-motorcycle", "Off-road", "dirt", 450, 55, 112, 42, 24, 9000, 45),
  bike(12, "Trail Explorer", "motos/adventure-motorcycle", "Off-road", "dirt", 900, 95, 225, 48, 23, 18000, 45),
  bike(13, "Bobber 900", "bikes/bobber-900", "Cruiser", "cruiser", 900, 52, 250, 40, 19, 7500, 36, true),
  bike(14, "Heritage Custom", "bikes/heritage-custom", "Cruiser", "cruiser", 1100, 64, 260, 43, 20, 10500, 35, true),
  bike(15, "Night Cruiser", "motos/cruiser-motorcycle", "Cruiser", "cruiser", 1200, 88, 300, 44, 21, 13000, 34),
  bike(16, "Road Chopper", "motos/chopper", "Cruiser", "chopper", 1450, 82, 310, 45, 21, 16000, 33),
  bike(17, "Grand Voyager", "motos/touring-motorcycle", "Touring", "grand-touring-bike", 1800, 124, 390, 50, 22, 24000, 44),
  bike(18, "Interceptor", "motos/police-motorcycle", "Touring", "grand-touring-bike", 1300, 125, 290, 53, 26, 26000, 48),
  bike(19, "Apex Sport 1000", "motos/sport-motorcycle", "Sport", "race-sport-bike", 999, 203, 200, 58, 30, 34000, 54),
  bike(20, "Hyperion 1300", "bikes/hyper-1300", "Sport", "race-sport-bike", 1340, 190, 264, 62, 29, 45000, 42, true),
  bike(21, "Falcon 750", "bikes/superbike-750", "Sport", "race-sport-bike", 750, 148, 203, 56, 28, 30000, 52, true, Math.PI),
  bike(22, "Raptor R1000", "bikes/superbike-1000", "Sport", "race-sport-bike", 998, 197, 201, 60, 31, 52000, 55, true, Math.PI),
  bike(23, "GP Racer", "bikes/gp-racer", "Sport", "race-sport-bike", 990, 240, 157, 64, 33, 65000, 58, true, Math.PI)
];

export const HIGH_END_PRICE = 24000;
export const BIKE_CATEGORIES = ["All", "High End", "Sport", "Street", "Classic", "Cruiser", "Off-road", "Touring", "Scooter"];
export const bikesIn = (category) => BIKES.filter((b) => category === "All" || (category === "High End" ? b.price >= HIGH_END_PRICE : b.type === category));
