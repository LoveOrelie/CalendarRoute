
document.addEventListener("DOMContentLoaded", () => {
  const startButton = document.getElementById("startNavigationButton");
  const stopButton = document.getElementById("stopNavigationButton");
  const startGpsButton = document.getElementById("startGpsButton");
  const stopGpsButton = document.getElementById("stopGpsButton");

  const modeSelect = document.getElementById("transportMode");
  const gpsStatus = document.getElementById("gpsStatus");
  const navigationStatus = document.getElementById("navigationStatus");
  const instructionBox = document.getElementById("navigationInstruction");
  const distanceBox = document.getElementById("remainingDistance");
  const durationBox = document.getElementById("remainingDuration");

  const map = window.CalendarVolunteer.getMap();

  let watchId = null;
  let currentPosition = null;
  let gpsMarker = null;
  let accuracyCircle = null;
  let routeLine = null;

  let navigationActive = false;
  let pendingNavigation = false;
  let currentRoute = null;
  let currentSteps = [];
  let currentStepIndex = 0;
  let lastReroute = 0;
  let lastSpokenStep = -1;
  let rerouting = false;

  function setInstruction(message, type = "active") {
    instructionBox.textContent = message;
    instructionBox.className = `navigation-instruction ${type}`;
  }

  function speak(message) {
    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "nl-BE";
    utterance.rate = 0.95;

    window.speechSynthesis.speak(utterance);
  }

  function startGps() {
    if (!navigator.geolocation) {
      gpsStatus.textContent = "GPS wordt niet ondersteund.";
      return;
    }

    if (watchId !== null) return;

    gpsStatus.textContent = "GPS-locatie wordt gezocht...";

    watchId = navigator.geolocation.watchPosition(
      onPosition,
      onGpsError,
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000
      }
    );

    startGpsButton.disabled = true;
    stopGpsButton.disabled = false;
  }

  function stopGps() {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }

    startGpsButton.disabled = false;
    stopGpsButton.disabled = true;
    gpsStatus.textContent = "GPS is gestopt.";
  }

  function onPosition(position) {
    currentPosition = {
      lat: position.coords.latitude,
      lon: position.coords.longitude
    };

    const accuracy = position.coords.accuracy;

    gpsStatus.textContent =
      `GPS actief. Nauwkeurigheid: ongeveer ${Math.round(accuracy)} meter.`;

    const location = [
      currentPosition.lat,
      currentPosition.lon
    ];

    if (!gpsMarker) {
      gpsMarker = L.circleMarker(location, {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#6254d9",
        fillOpacity: 1
      }).addTo(map).bindPopup("Jouw locatie");
    } else {
      gpsMarker.setLatLng(location);
    }

    if (!accuracyCircle) {
      accuracyCircle = L.circle(location, {
        radius: accuracy,
        color: "#6254d9",
        fillOpacity: 0.08,
        weight: 1
      }).addTo(map);
    } else {
      accuracyCircle.setLatLng(location);
      accuracyCircle.setRadius(accuracy);
    }

    // BELANGRIJK: start de navigatie zodra GPS een locatie heeft.
    if (pendingNavigation && navigationActive) {
      pendingNavigation = false;
      calculateNavigationRoute();
      return;
    }

    if (navigationActive) {
      updateNavigationProgress();
    }
  }

  function onGpsError(error) {
    const messages = {
      1: "Locatietoestemming geweigerd. Geef de browser toegang tot GPS.",
      2: "Je locatie kon niet worden bepaald. Controleer je GPS.",
      3: "GPS reageert te traag. Probeer opnieuw."
    };

    gpsStatus.textContent =
      messages[error.code] || "Er is een GPS-fout opgetreden.";

    if (pendingNavigation) {
      pendingNavigation = false;
      navigationActive = false;
      startButton.disabled = false;
      stopButton.disabled = true;
      navigationStatus.textContent = "Navigatie kon niet starten.";
    }
  }

  function getRemainingStreets() {
    const route = window.CalendarVolunteer.getSelectedRoute();

    if (!route) return [];

    return route.streets
      .map((street, index) => ({
        ...street,
        originalIndex: index
      }))
      .filter(street =>
        !route.completed.includes(street.originalIndex)
      );
  }

  async function startNavigation() {
    const selectedRoute =
      window.CalendarVolunteer.getSelectedRoute();

    if (!selectedRoute) {
      navigationStatus.textContent =
        "Selecteer eerst je naam en route.";
      return;
    }

    if (!getRemainingStreets().length) {
      navigationStatus.textContent =
        "Er zijn geen openstaande straten.";
      return;
    }

    navigationActive = true;
    startButton.disabled = true;
    stopButton.disabled = false;

    if (!currentPosition) {
      pendingNavigation = true;
      navigationStatus.textContent =
        "Wachten op GPS-locatie...";
      setInstruction("GPS wordt gestart. Even geduld...");

      startGps();
      return;
    }

    await calculateNavigationRoute();
  }

  async function calculateNavigationRoute() {
    if (!currentPosition || !navigationActive || rerouting) return;

    const remaining = getRemainingStreets();

    if (!remaining.length) {
      finishNavigation();
      return;
    }

    rerouting = true;
    navigationStatus.textContent = "Route wordt berekend...";

    try {
      const ordered = CalendarRouteEngine.optimizeOrder(
        remaining,
        currentPosition
      );

      const points = [
        currentPosition,
        ...ordered.map(street => ({
          lat: street.lat,
          lon: street.lon
        }))
      ];

      const route = await CalendarRouteEngine.calculate(
        points,
        modeSelect.value
      );

      if (!navigationActive) return;

      currentRoute = route;
      currentSteps = route.legs.flatMap(
        leg => leg.steps || []
      );

      currentStepIndex = 0;
      lastSpokenStep = -1;

      drawRoute(route);

      distanceBox.textContent =
        CalendarRouteEngine.formatDistance(route.distance);

      durationBox.textContent =
        CalendarRouteEngine.formatDuration(route.duration);

      navigationStatus.textContent =
        `${ordered.length} bestemmingen in je route.`;

      if (currentSteps.length) {
        announceCurrentStep();
      } else {
        setInstruction("Volg de route op de kaart.");
      }

      lastReroute = Date.now();

    } catch (error) {
      navigationStatus.textContent =
        "Route kon niet worden berekend: " + error.message;

      setInstruction(
        "De routeprovider is momenteel niet bereikbaar.",
        "error"
      );

    } finally {
      rerouting = false;
    }
  }

  function drawRoute(route) {
    if (routeLine) {
      map.removeLayer(routeLine);
    }

    const coordinates = route.geometry.coordinates.map(
      coordinate => [coordinate[1], coordinate[0]]
    );

    routeLine = L.polyline(coordinates, {
      color: "#6254d9",
      weight: 6,
      opacity: 0.8
    }).addTo(map);

    const bounds = routeLine.getBounds();

    if (gpsMarker) {
      bounds.extend(gpsMarker.getLatLng());
    }

    map.fitBounds(bounds, { padding: [35, 35] });
  }

  function describeStep(step) {
    const type = step.maneuver?.type;
    const modifier = step.maneuver?.modifier;
    const road = step.name ? ` naar ${step.name}` : "";

    if (type === "depart") {
      return `Vertrek${road}.`;
    }

    if (type === "arrive") {
      return "Je bent aangekomen op je bestemming.";
    }

    if (type === "roundabout" || type === "rotary") {
      return `Neem de rotonde${road}.`;
    }

    if (type === "turn") {
      const turns = {
        left: "Sla linksaf",
        right: "Sla rechtsaf",
        sharp_left: "Sla scherp linksaf",
        sharp_right: "Sla scherp rechtsaf",
        slight_left: "Houd licht links aan",
        slight_right: "Houd licht rechts aan",
        straight: "Ga rechtdoor",
        uturn: "Keer om"
      };

      return `${turns[modifier] || "Volg de weg"}${road}.`;
    }

    if (type === "continue") {
      return `Ga rechtdoor${road}.`;
    }

    return `Volg de route${road}.`;
  }

  function announceCurrentStep() {
    const step = currentSteps[currentStepIndex];

    if (!step) return;

    const instruction = describeStep(step);

    setInstruction(instruction);

    if (lastSpokenStep !== currentStepIndex) {
      speak(instruction);
      lastSpokenStep = currentStepIndex;
    }
  }

  function updateNavigationProgress() {
    if (!currentRoute || !currentSteps.length) return;

    const step = currentSteps[currentStepIndex];

    if (!step?.maneuver?.location) return;

    const target = {
      lat: step.maneuver.location[1],
      lon: step.maneuver.location[0]
    };

    const distance = CalendarRouteEngine.distance(
      currentPosition,
      target
    );

    if (
      distance < 30 &&
      currentStepIndex < currentSteps.length - 1
    ) {
      currentStepIndex++;
      announceCurrentStep();
    }

    if (
      distanceFromRoute() > 100 &&
      Date.now() - lastReroute > 15000
    ) {
      navigationStatus.textContent =
        "Je wijkt af van de route. Nieuwe route wordt gezocht.";

      calculateNavigationRoute();
    }
  }

  function distanceFromRoute() {
    if (!currentRoute?.geometry?.coordinates?.length) {
      return 0;
    }

    let nearest = Infinity;

    for (const coordinate of currentRoute.geometry.coordinates) {
      const point = {
        lat: coordinate[1],
        lon: coordinate[0]
      };

      const distance = CalendarRouteEngine.distance(
        currentPosition,
        point
      );

      nearest = Math.min(nearest, distance);
    }

    return nearest;
  }

  function finishNavigation() {
    navigationActive = false;
    pendingNavigation = false;

    stopGps();

    startButton.disabled = false;
    stopButton.disabled = true;

    navigationStatus.textContent =
      "Alle straten zijn afgewerkt.";

    setInstruction("Je route is voltooid!", "finished");

    speak("Je route is voltooid.");

    distanceBox.textContent = "0 m";
    durationBox.textContent = "0 min";
  }

  function stopNavigation() {
    navigationActive = false;
    pendingNavigation = false;
    rerouting = false;

    stopGps();

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    startButton.disabled = false;
    stopButton.disabled = true;

    navigationStatus.textContent = "Navigatie gestopt.";
    setInstruction("Navigatie is gestopt.");

    distanceBox.textContent = "--";
    durationBox.textContent = "--";
  }

  startButton.addEventListener("click", startNavigation);
  stopButton.addEventListener("click", stopNavigation);
  startGpsButton.addEventListener("click", startGps);
  stopGpsButton.addEventListener("click", stopGps);

  window.addEventListener("calendarRouteChanged", () => {
    if (navigationActive) {
      stopNavigation();
    }
  });

  window.addEventListener("pagehide", stopNavigation);
});
