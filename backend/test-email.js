
require("dotenv").config();

const transporter = require("./src/config/mailer");

async function testEmail() {
    try {
        await transporter.verify();
        console.log("Gmail SMTP connection successful!");

        const info = await transporter.sendMail({
            from: `"RoomReserve" <${process.env.EMAIL_USER}>`,
            to: process.env.EMAIL_USER,
            subject: "RoomReserve Email Test",
            text: "Success! RoomReserve can send emails."
        });

        console.log("Test email accepted:", info.messageId);
    } catch (error) {
        console.error("Email test failed:", error.message);
    }
}

testEmail();
