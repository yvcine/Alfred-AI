// Animation hero card — effet de frappe
const messages = document.querySelectorAll(".hero-card-msg");

messages.forEach((msg, i) => {
    msg.style.opacity = "0";
    msg.style.transform = "translateY(10px)";
    msg.style.transition = "all 0.4s ease";

    setTimeout(() => {
        msg.style.opacity = "1";
        msg.style.transform = "translateY(0)";
    }, i * 600);
});

// Navbar scroll effect
window.addEventListener("scroll", () => {
    const navbar = document.querySelector(".navbar");
    if (window.scrollY > 20) {
        navbar.style.boxShadow = "0 4px 20px rgba(0,0,0,0.3)";
    } else {
        navbar.style.boxShadow = "none";
    }
});