"use strict";
let previousFocus = null;
let popupCanClose = true;
const popup = document.getElementById("notificationPopup");
const popupTitle = document.getElementById("popupTitle");
const popupContent = document.getElementById("popupContent");
const popupFooter = document.getElementById("popupFooter");
const popupClose = document.getElementById("popupClose");

function openPopup(title, heading, message, buttons = [], options = {}) {
    previousFocus = document.activeElement;
    popupCanClose = options.closable !== false;

    popupTitle.textContent = title;

    popupContent.replaceChildren();

    if (heading) {
        const h3 = document.createElement("h3");
        h3.textContent = heading;
        popupContent.appendChild(h3);
    }

    if (message) {
        const p = document.createElement("p");
        p.textContent = message;
        popupContent.appendChild(p);
    }

    popupFooter.replaceChildren();

    for (const buttonInfo of buttons) {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = buttonInfo.text;
        button.className = buttonInfo.primary
            ? "popup-confirm"
            : "popup-cancel";

        button.addEventListener("click", buttonInfo.action);

        popupFooter.appendChild(button);
    }

    popupClose.hidden = !popupCanClose;

    popup.hidden = false;
    document.body.style.overflow = "hidden";

    requestAnimationFrame(() => {
        popup.classList.add("active");

        const firstButton = popupFooter.querySelector("button");
        if (firstButton) firstButton.focus();
        else popupClose.focus();
    });
}

function closePopup() {
    if (popup.hidden || !popupCanClose) return;

    popup.classList.remove("active");

    setTimeout(() => {
        popup.hidden = true;
        document.body.style.overflow = "";

        if (previousFocus && typeof previousFocus.focus === "function") {
            previousFocus.focus();
        }
    }, 250);
}

function showMessage(title, message) {
    openPopup(
        title,
        title,
        message,
        [{ text: "OK", primary: true, action: closePopup }]
    );
}

function askConfirmation(title, message) {
    return new Promise(resolve => {
        openPopup(
            title,
            title,
            message,
            [
                {
                    text: "Cancel",
                    action: () => {
                        closePopup();
                        resolve(false);
                    }
                },
                {
                    text: "Confirm",
                    primary: true,
                    action: () => {
                        closePopup();
                        resolve(true);
                    }
                }
            ]
        );
    });
}

popupClose.addEventListener("click", closePopup);

popup.addEventListener("click", event => {
    if (event.target === popup) closePopup();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !popup.hidden) {
        closePopup();
    }

    if (event.key === "Tab" && !popup.hidden) {
        const focusable = [
            ...popup.querySelectorAll(
                'button:not([hidden]), input:not([hidden]), textarea:not([hidden]), select:not([hidden])'
            )
        ].filter(element => !element.disabled);

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
});

      /* =========================================
   GTA V REDIRECT CONFIRMATION
========================================= */

const gta5Link = document.getElementById("gta5Link");

gta5Link.addEventListener("click", function(event) {

    // Prevent immediate navigation
    event.preventDefault();

    // Get the destination URL
    const destination = this.href;

    // Display confirmation popup
    openPopup(
        "GTA V",
        "Before you continue",
        "GTA V takes a long time (several minutes) to load because it is a large game, and doesn't work well on slower school computers.\n\nTo play, click Continue, then click Sandbox or Story mode (sandbox mode recommended).\n\nPay attention to the prompts at the bottom while loading in and use the keyboard to choose what options you want once you are in the loading screen.",
        [
            {
                text: "Continue",
                primary: true,
                action: () => {
                    closePopup();

                    // Redirect only after clicking OK
                    window.location.href = destination;
                }
            }
        ]
    );

});
