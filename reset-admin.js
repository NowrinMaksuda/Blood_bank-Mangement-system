
const admin = require("firebase-admin");

const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

async function resetPassword() {
    try {
        const email = "admin@bloodbridge.org";

        const user = await admin.auth().getUserByEmail(email);

        await admin.auth().updateUser(user.uid, {
            password: "123456"
        });

        console.log("Password Reset Successful!");
        console.log("Admin Email:", user.email);

    } catch (error) {
        console.log("Error:", error.message);
    }
}

resetPassword();
