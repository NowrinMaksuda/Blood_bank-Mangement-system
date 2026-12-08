
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const serviceAccount = require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount)
});

async function resetAdminPassword() {
  try {
    const email = "admin@bloodbridge.org";

    // admin password
    const newPassword = "123456";

    if (newPassword === "REPLACE_WITH_YOUR_NEW_PASSWORD") {
      throw new Error("Please set your new password first.");
    }

    const auth = getAuth();
    const user = await auth.getUserByEmail(email);

    await auth.updateUser(user.uid, {
      password: newPassword
    });

    console.log("Admin password updated successfully!");
    console.log("Admin email:", email);

  } catch (error) {
    console.error("Error:", error.message);
  }
}

resetAdminPassword();
