
document.addEventListener("DOMContentLoaded", () => {
  console.log("CalendarRoute is geladen.");

  document.querySelectorAll("[data-back]").forEach(button => {
    button.addEventListener("click", () => {
      window.history.back();
    });
  });
});
