document.addEventListener("DOMContentLoaded", function () {

    const btnUpdateProfile = document.getElementById("btnUpdateProfile");
    const btnChangePassword = document.getElementById("btnChangePassword");

    if (btnUpdateProfile) {

        btnUpdateProfile.addEventListener("click", function () {

            window.location.href = "/profile/edit";

        });

    }

    if (btnChangePassword) {

        btnChangePassword.addEventListener("click", function () {

            window.location.href = "/profile/change-password";

        });

    }

});
$(function () {

    $("#btnUpdateProfile").on("click", function () {

        window.location.href = "/profile/edit";

    });

    $("#btnChangePassword").on("click", function () {

        window.location.href = "/profile/change-password";

    });

});