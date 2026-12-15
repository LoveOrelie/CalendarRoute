
document.addEventListener("DOMContentLoaded", () => {
  const townInput = document.getElementById("town");
  const streetInput = document.getElementById("streetSearch");
  const searchButton = document.getElementById("searchStreetButton");
  const searchResults = document.getElementById("searchResults");
  const selectedContainer = document.getElementById("selectedStreets");
  const clearButton = document.getElementById("clearStreetsButton");
  const volunteerInput = document.getElementById("volunteerName");
  const saveButton = document.getElementById("saveRouteButton");
  const savedContainer = document.getElementById("savedRoutes");
  const searchStatus = document.getElementById("searchStatus");
  const saveStatus = document.getElementById("saveStatus");

  let selectedStreets = [];

  const map = L.map("map").setView([50.95, 3.55], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19
  }).addTo(map);

  const streetMarkers = L.layerGroup().addTo(map);

  function renderSelected() {
    if (!selectedStreets.length) {
      selectedContainer.textContent = "Nog geen straten geselecteerd.";
      streetMarkers.clearLayers();
      return;
    }

    selectedContainer.innerHTML = "";
    streetMarkers.clearLayers();

    selectedStreets.forEach((street, index) => {
      const item = document.createElement("div");
      item.className = "street-item";

      const name = document.createElement("span");
      name.textContent = street.name;

      const remove = document.createElement("button");
      remove.className = "secondary";
      remove.textContent = "Verwijderen";
      remove.addEventListener("click", () => {
        selectedStreets.splice(index, 1);
        renderSelected();
      });

      item.append(name, remove);
      selectedContainer.appendChild(item);

      L.marker([street.lat, street.lon])
        .addTo(streetMarkers)
        .bindPopup(street.name);
    });
  }

  async function searchStreets() {
    const town = townInput.value.trim();
    const query = streetInput.value.trim();

    if (!town || !query) {
      searchStatus.textContent = "Vul een gemeente en straatnaam in.";
      return;
    }

    searchButton.disabled = true;
    searchStatus.textContent = "Straten zoeken...";

    try {
      const params = new URLSearchParams({
        street: query,
        city: town,
        country: "Belgium",
        format: "json",
        limit: "8"
      });

      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params}`
      );

      if (!response.ok) {
        throw new Error("Zoeken is tijdelijk niet beschikbaar.");
      }

      const results = await response.json();

      searchResults.innerHTML = "";

      if (!results.length) {
        searchStatus.textContent = "Geen straten gevonden.";
        return;
      }

      searchStatus.textContent = `${results.length} resultaten gevonden.`;

      results.forEach(result => {
        const item = document.createElement("div");
        item.className = "search-result";

        const name = document.createElement("span");
        name.textContent = result.display_name;

        const addButton = document.createElement("button");
        addButton.textContent = "Toevoegen";

        addButton.addEventListener("click", () => {
          const street = {
            name: result.name || query,
            lat: Number(result.lat),
            lon: Number(result.lon),
            osmId: result.osm_id,
            osmType: result.osm_type
          };

          const exists = selectedStreets.some(
            selected => selected.osmId === street.osmId
          );

          if (exists) {
            searchStatus.textContent = "Deze straat is al geselecteerd.";
            return;
          }

          selectedStreets.push(street);
          renderSelected();
          map.setView([street.lat, street.lon], 16);
        });

        item.append(name, addButton);
        searchResults.appendChild(item);
      });

      const first = results[0];
      map.setView([Number(first.lat), Number(first.lon)], 14);
    } catch (error) {
      searchStatus.textContent = error.message;
    } finally {
      searchButton.disabled = false;
    }
  }

  function renderSavedRoutes() {
    const routes = CalendarStorage.getRoutes();
    savedContainer.innerHTML = "";

    if (!routes.length) {
      savedContainer.textContent = "Er zijn nog geen routes opgeslagen.";
      return;
    }

    routes.forEach(route => {
      const card = document.createElement("div");
      card.className = "route-card";

      const title = document.createElement("h3");
      title.textContent = route.name;

      const town = document.createElement("p");
      town.textContent = route.town;

      const streets = document.createElement("p");
      streets.textContent = `${route.streets.length} straten`;

      const remove = document.createElement("button");
      remove.className = "secondary";
      remove.textContent = "Route verwijderen";

      remove.addEventListener("click", () => {
        if (confirm(`Route van ${route.name} verwijderen?`)) {
          CalendarStorage.deleteRoute(route.id);
          renderSavedRoutes();
        }
      });

      card.append(title, town, streets, remove);
      savedContainer.appendChild(card);
    });
  }

  function saveRoute() {
    const volunteer = volunteerInput.value.trim();
    const town = townInput.value.trim();

    if (!volunteer || !town || !selectedStreets.length) {
      saveStatus.textContent =
        "Vul de naam en gemeente in en selecteer minstens één straat.";
      return;
    }

    CalendarStorage.addRoute({
      id: crypto.randomUUID(),
      name: volunteer,
      town,
      streets: [...selectedStreets],
      completed: [],
      createdAt: new Date().toISOString()
    });

    selectedStreets = [];
    volunteerInput.value = "";
    renderSelected();
    renderSavedRoutes();

    saveStatus.textContent = "Route opgeslagen.";
  }

  searchButton.addEventListener("click", searchStreets);

  streetInput.addEventListener("keydown", event => {
    if (event.key === "Enter") searchStreets();
  });

  clearButton.addEventListener("click", () => {
    selectedStreets = [];
    renderSelected();
  });

  saveButton.addEventListener("click", saveRoute);

  renderSelected();
  renderSavedRoutes();
});
