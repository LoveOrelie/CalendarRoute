
document.addEventListener("DOMContentLoaded", () => {
  const volunteerSelect = document.getElementById("volunteerSelect");
  const streetsContainer = document.getElementById("volunteerStreets");
  const routeStatus = document.getElementById("routeStatus");

  const map = L.map("map").setView([50.95, 3.55], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19
  }).addTo(map);

  const routeLayer = L.layerGroup().addTo(map);

  let selectedRoute = null;

  function getRoutes() {
    return CalendarStorage.getRoutes();
  }

  function loadVolunteers() {
    const routes = getRoutes();
    const names = [...new Set(routes.map(route => route.name))];

    volunteerSelect.innerHTML =
      '<option value="">Selecteer je naam</option>';

    names.forEach(name => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      volunteerSelect.appendChild(option);
    });
  }

  function renderRoute() {
    routeLayer.clearLayers();
    streetsContainer.innerHTML = "";

    if (!selectedRoute) {
      streetsContainer.textContent = "Nog geen route geselecteerd.";
      return;
    }

    selectedRoute.streets.forEach((street, index) => {
      const completed = selectedRoute.completed.includes(index);

      const item = document.createElement("div");
      item.className = "street-item";

      const name = document.createElement("span");
      name.textContent = `${completed ? "✓ " : ""}${street.name}`;
      name.className = completed ? "street-completed" : "street-pending";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = completed;
      checkbox.style.width = "20px";
      checkbox.style.margin = "0";

      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          if (!selectedRoute.completed.includes(index)) {
            selectedRoute.completed.push(index);
          }
        } else {
          selectedRoute.completed =
            selectedRoute.completed.filter(value => value !== index);
        }

        CalendarStorage.updateRoute(selectedRoute);
        renderRoute();
      });

      item.append(name, checkbox);
      streetsContainer.appendChild(item);

      const marker = L.marker([street.lat, street.lon])
        .addTo(routeLayer)
        .bindPopup(street.name);

      if (completed) {
        marker.setOpacity(0.45);
      }
    });

    const completedCount = selectedRoute.completed.length;
    const total = selectedRoute.streets.length;

    routeStatus.textContent =
      `${completedCount} van de ${total} straten afgewerkt.`;

    const bounds = routeLayer.getBounds();

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [30, 30] });
    }
  }

  function selectVolunteer() {
    const name = volunteerSelect.value;

    if (!name) {
      selectedRoute = null;
      renderRoute();
      routeStatus.textContent = "Kies je naam om je route te bekijken.";
      return;
    }

    const routes = getRoutes().filter(route => route.name === name);

    if (!routes.length) {
      selectedRoute = null;
      renderRoute();
      routeStatus.textContent = "Geen routes gevonden.";
      return;
    }

    if (routes.length === 1) {
      selectedRoute = routes[0];
    } else {
      const routeChoice = prompt(
        "Je hebt meerdere routes. Kies een route:\n" +
        routes.map((route, index) =>
          `${index + 1}. ${route.town} (${route.streets.length} straten)`
        ).join("\n")
      );

      const choice = Number(routeChoice) - 1;

      if (!Number.isInteger(choice) || !routes[choice]) {
        selectedRoute = null;
        renderRoute();
        routeStatus.textContent = "Geen route geselecteerd.";
        return;
      }

      selectedRoute = routes[choice];
    }

    renderRoute();
    window.dispatchEvent(new CustomEvent("calendarRouteChanged", {
      detail: selectedRoute
    }));
  }

  volunteerSelect.addEventListener("change", selectVolunteer);

  loadVolunteers();

  window.CalendarVolunteer = {
    getSelectedRoute() {
      return selectedRoute;
    },

    refresh() {
      loadVolunteers();
      selectVolunteer();
    },

    completeStreet(index) {
      if (!selectedRoute) return;

      if (!selectedRoute.completed.includes(index)) {
        selectedRoute.completed.push(index);
        CalendarStorage.updateRoute(selectedRoute);
        renderRoute();
      }
    },

    getMap() {
      return map;
    },

    getRouteLayer() {
      return routeLayer;
    }
  };
});
