
const CalendarStorage = {
  key: "calendarRouteRoutes",

  getRoutes() {
    try {
      return JSON.parse(localStorage.getItem(this.key)) || [];
    } catch (error) {
      console.error("Routes ophalen mislukt:", error);
      return [];
    }
  },

  saveRoutes(routes) {
    localStorage.setItem(this.key, JSON.stringify(routes));
  },

  addRoute(route) {
    const routes = this.getRoutes();
    routes.push(route);
    this.saveRoutes(routes);
  },

  deleteRoute(id) {
    const routes = this.getRoutes().filter(route => route.id !== id);
    this.saveRoutes(routes);
  },

  updateRoute(updatedRoute) {
    const routes = this.getRoutes().map(route =>
      route.id === updatedRoute.id ? updatedRoute : route
    );
    this.saveRoutes(routes);
  }
};

window.CalendarStorage = CalendarStorage;
