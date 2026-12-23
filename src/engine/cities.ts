// The large US cities a move may start or end in, how a visitor writes them, and the road miles between two of them.
// Everything is in this file, so a distance needs no request. The list keeps to the 48 joined states, which a truck can
// reach, and goes from large to small: a name that several cities share means the first of them, the largest.

export interface City {
  name: string;
  state: string;
  latitude: number;
  longitude: number;
}

export interface CityMatch {
  city: City;
  // The other cities of the list with that name, when the visitor gave no state.
  others: City[];
  // True for a name with a typing error, so the visitor is told how it was read.
  guessed: boolean;
}

// Interstates run about this much longer than the straight line between two large US cities. It is an average over
// known routes, most of them within a tenth of it: a road through the Rockies runs longer still.
export const ROAD_FACTOR = 1.14;
// What a move inside one city drives.
const MILES_ACROSS_TOWN = 10;
const EARTH_RADIUS_MILES = 3958.8;

const LIST = `
New York NY 40.71 -74.01|Los Angeles CA 34.05 -118.24|Chicago IL 41.88 -87.63|Houston TX 29.76 -95.37
Phoenix AZ 33.45 -112.07|Philadelphia PA 39.95 -75.17|San Antonio TX 29.42 -98.49|San Diego CA 32.72 -117.16
Dallas TX 32.78 -96.80|Jacksonville FL 30.33 -81.66|Fort Worth TX 32.76 -97.33|Austin TX 30.27 -97.74
San Jose CA 37.34 -121.89|Charlotte NC 35.23 -80.84|Columbus OH 39.96 -83.00|Indianapolis IN 39.77 -86.16
San Francisco CA 37.77 -122.42|Seattle WA 47.61 -122.33|Denver CO 39.74 -104.99|Oklahoma City OK 35.47 -97.52
Nashville TN 36.16 -86.78|Washington DC 38.91 -77.04|El Paso TX 31.76 -106.49|Las Vegas NV 36.17 -115.14
Boston MA 42.36 -71.06|Detroit MI 42.33 -83.05|Portland OR 45.52 -122.68|Louisville KY 38.25 -85.76
Memphis TN 35.15 -90.05|Baltimore MD 39.29 -76.61|Milwaukee WI 43.04 -87.91|Albuquerque NM 35.08 -106.65
Tucson AZ 32.22 -110.97|Fresno CA 36.74 -119.79|Sacramento CA 38.58 -121.49|Mesa AZ 33.42 -111.83
Atlanta GA 33.75 -84.39|Kansas City MO 39.10 -94.58|Colorado Springs CO 38.83 -104.82|Raleigh NC 35.78 -78.64
Omaha NE 41.26 -95.93|Miami FL 25.76 -80.19|Virginia Beach VA 36.85 -75.98|Long Beach CA 33.77 -118.19
Oakland CA 37.80 -122.27|Minneapolis MN 44.98 -93.27|Bakersfield CA 35.37 -119.02|Tulsa OK 36.15 -95.99
Tampa FL 27.95 -82.46|Arlington TX 32.74 -97.11|Wichita KS 37.69 -97.34|Aurora CO 39.73 -104.83
New Orleans LA 29.95 -90.07|Cleveland OH 41.50 -81.69|Anaheim CA 33.84 -117.91|Henderson NV 36.04 -114.98
Orlando FL 28.54 -81.38|Lexington KY 38.04 -84.50|Stockton CA 37.96 -121.29|Riverside CA 33.95 -117.40
Corpus Christi TX 27.80 -97.40|Irvine CA 33.68 -117.83|Cincinnati OH 39.10 -84.51|Newark NJ 40.74 -74.17
Saint Paul MN 44.95 -93.09|Pittsburgh PA 40.44 -80.00|Greensboro NC 36.07 -79.79|Durham NC 35.99 -78.90
Lincoln NE 40.81 -96.70|Jersey City NJ 40.72 -74.04|Plano TX 33.02 -96.70|Saint Louis MO 38.63 -90.20
Madison WI 43.07 -89.40|Chandler AZ 33.31 -111.84|Gilbert AZ 33.35 -111.79|Reno NV 39.53 -119.81
Buffalo NY 42.89 -78.88|Chula Vista CA 32.64 -117.08|Fort Wayne IN 41.08 -85.14|Lubbock TX 33.58 -101.86
Saint Petersburg FL 27.77 -82.64|Toledo OH 41.65 -83.54|Laredo TX 27.51 -99.51|Glendale AZ 33.54 -112.19
Scottsdale AZ 33.49 -111.92|Winston-Salem NC 36.10 -80.24|Chesapeake VA 36.77 -76.29|Norfolk VA 36.85 -76.29
Boise ID 43.62 -116.20|Richmond VA 37.54 -77.44|Spokane WA 47.66 -117.43|Des Moines IA 41.59 -93.62
Tacoma WA 47.25 -122.44|Modesto CA 37.64 -121.00|San Bernardino CA 34.11 -117.29|Fontana CA 34.09 -117.44
Fayetteville NC 35.05 -78.88|Rochester NY 43.16 -77.61|Salt Lake City UT 40.76 -111.89|Birmingham AL 33.52 -86.80
Montgomery AL 32.38 -86.31|Little Rock AR 34.75 -92.29|Augusta GA 33.47 -81.97|Huntsville AL 34.73 -86.59
Grand Rapids MI 42.96 -85.67|Amarillo TX 35.22 -101.83|Knoxville TN 35.96 -83.92|Worcester MA 42.26 -71.80
Providence RI 41.82 -71.41|Tallahassee FL 30.44 -84.28|Chattanooga TN 35.05 -85.31|Baton Rouge LA 30.45 -91.19
Akron OH 41.08 -81.52|Sioux Falls SD 43.55 -96.73|Fort Lauderdale FL 26.12 -80.14|Jackson MS 32.30 -90.18
Mobile AL 30.69 -88.04|Shreveport LA 32.53 -93.75|Eugene OR 44.05 -123.09|Springfield MO 37.21 -93.29
Fort Collins CO 40.59 -105.08|Columbia SC 34.00 -81.03|Charleston SC 32.78 -79.93|Savannah GA 32.08 -81.09
Dayton OH 39.76 -84.19|Syracuse NY 43.05 -76.15|Kansas City KS 39.11 -94.63|Columbus GA 32.46 -84.99
Aurora IL 41.76 -88.32|Springfield MA 42.10 -72.59|Hartford CT 41.77 -72.67|New Haven CT 41.31 -72.93
Cedar Rapids IA 41.98 -91.67|Topeka KS 39.05 -95.68|Fargo ND 46.88 -96.79|Billings MT 45.78 -108.50
Manchester NH 42.99 -71.46|Wilmington NC 34.23 -77.94|Wilmington DE 39.74 -75.55|Albany NY 42.65 -73.76
Portland ME 43.66 -70.26
Arlington VA 38.88 -77.10|Glendale CA 34.14 -118.26|Rochester MN 44.02 -92.47|Springfield IL 39.78 -89.65
Asheville NC 35.60 -82.55|Santa Fe NM 35.69 -105.94|Charleston WV 38.35 -81.63|Cheyenne WY 41.14 -104.82
Burlington VT 44.48 -73.21`;

const CITIES: City[] = LIST.trim().split(/[\n|]/).map((line) => {
  const [, name, state, latitude, longitude] = /^(.+) ([A-Z]{2}) (\S+) (\S+)$/.exec(line)!;
  return { name, state, latitude: Number(latitude), longitude: Number(longitude) };
});

const STATES: Record<string, string> = {
  alabama: 'AL', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  florida: 'FL', georgia: 'GA', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY',
  louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH',
  'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
  oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA',
  'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC',
};

// The short names people type for a city.
const NICKNAMES: Record<string, string> = {
  nyc: 'new york', 'new york city': 'new york', manhattan: 'new york', brooklyn: 'new york', queens: 'new york',
  bronx: 'new york', la: 'los angeles', sf: 'san francisco', 'san fran': 'san francisco', philly: 'philadelphia',
  dc: 'washington', 'washington dc': 'washington', vegas: 'las vegas', nola: 'new orleans', slc: 'salt lake city',
  okc: 'oklahoma city', kc: 'kansas city', indy: 'indianapolis', atl: 'atlanta', chitown: 'chicago', stl: 'saint louis',
  'st pete': 'saint petersburg', jax: 'jacksonville', 'twin cities': 'minneapolis', abq: 'albuquerque',
  'winston salem': 'winston-salem',
};

const plain = (text: string) => text.toLowerCase().replace(/[.']/g, '').replace(/[\s,;/]+/g, ' ').trim()
  .replace(/^st /, 'saint ').replace(/^ft /, 'fort ');
const nameOf = (city: City) => plain(city.name);

// The typing errors between two words: letters left out, added, changed, or swapped with the next one.
function typos(a: string, b: string): number {
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2] + 1 : Infinity;
      next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), swapped));
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}

// The state a text ends with, by its two letters or its name, and what stands before it.
function withoutState(text: string): { name: string; state?: string } {
  const words = text.split(' ');
  for (const count of [2, 1, 3]) {
    const tail = words.slice(-count).join(' ');
    const state = STATES[tail] ?? (Object.values(STATES).includes(tail.toUpperCase()) ? tail.toUpperCase() : undefined);
    if (state && words.length > count) {
      return { name: words.slice(0, -count).join(' '), state };
    }
  }
  return { name: text };
}

function named(name: string, state?: string): City[] {
  const wanted = NICKNAMES[name] ?? name;
  return CITIES.filter((city) => nameOf(city) === wanted && (!state || city.state === state));
}

// The city a visitor means, however it is written: `dallas`, `Dallas, TX`, `Austin Texas`, `NYC`, `St. Louis`, or with
// a typing error. Null for a place that is not in the list.
export function findCity(text: string): CityMatch | null {
  const whole = plain(text).replace(/ (usa|us|united states)$/, '').replace(/ \d{5}(-\d{4})?$/, '');
  const { name, state } = withoutState(whole);
  // A whole text comes first: New York and Washington are cities as well as states.
  const [city, ...others] = [...named(whole), ...(state ? named(name, state) : [])];
  if (city) {
    return { city, others: state ? [] : others, guessed: false };
  }
  const allowed = name.length >= 10 ? 2 : 1;
  const close = name.length < 5 ? [] : CITIES.filter((known) => (!state || known.state === state)
    && typos(nameOf(known), name) <= allowed);
  return close.length > 0 ? { city: close[0], others: [], guessed: true } : null;
}

export const cityLabel = ({ name, state }: City) => `${name}, ${state}`;

// The miles a truck drives from one city to another, estimated from the great circle between them.
export function roadMiles(from: City, to: City): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const [a, b] = [radians(from.latitude), radians(to.latitude)];
  const across = Math.sin((b - a) / 2) ** 2
    + Math.cos(a) * Math.cos(b) * Math.sin(radians(to.longitude - from.longitude) / 2) ** 2;
  const straight = 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(across));
  return Math.max(MILES_ACROSS_TOWN, Math.round(straight * ROAD_FACTOR));
}
