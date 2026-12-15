
const CalendarRouteEngine = {
  providers: {
    walking: "https://routing.openstreetmap.de/routed-foot",
    driving: "https://router.project-osrm.org"
  },

  async calculate(points, mode = "walking") {
    if (!Array.isArray(points) || points.length < 2) {
      throw new Error("Er zijn minstens twee routepunten nodig.");
    }

    const provider = this.providers[mode];

    if (!provider) {
      throw new Error("Onbekende vervoersmodus.");
    }

    const coordinates = points
      .map(point => `${point.lon},${point.lat}`)
      .join(";");

    const url =
      `${provider}/route/v1/driving/${coordinates}` +
      "?overview=full&geometries=geojson&steps=true";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("De routeprovider reageert niet.");
    }

    const data = await response.json();

    if (data.code !== "Ok" || !data.routes?.length) {
      throw new Error("Geen route gevonden.");
    }

    return data.routes[0];
  },

  optimizeOrder(points, start) {
    const remaining = [...points];
    const ordered = [];
    let current = start;

    while (remaining.length) {
      let nearestIndex = 0;
      let nearestDistance = Infinity;

      remaining.forEach((point, index) => {
        const distance = this.distance(current, point);

        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      });

      const next = remaining.splice(nearestIndex, 1)[0];
      ordered.push(next);
      current = next;
    }

    return ordered;
  },

  distance(a, b) {
    const earthRadius = 6371000;
    const toRadians = value => value * Math.PI / 180;

    const lat1 = toRadians(a.lat);
    const lat2 = toRadians(b.lat);
    const deltaLat = toRadians(b.lat - a.lat);
    const deltaLon = toRadians(b.lon - a.lon);

    const value =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLon / 2) ** 2;

    return earthRadius * 2 *
      Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  },

  formatDistance(meters) {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }

    return `${(meters / 1000).toFixed(1)} km`;
  },

  formatDuration(seconds) {
    const minutes = Math.round(seconds / 60);

    if (minutes < 60) {
      return `${minutes} min`;
    }

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return `${hours} u ${remainingMinutes} min`;
  }
};

window.CalendarRouteEngine = CalendarRouteEngine;
