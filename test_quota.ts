import { google } from "googleapis";
import { storage } from "./server/storage";
import { decryptString } from "./server/crypto";

async function run() {
  try {
    const credsStr = await storage.getSetting("google_drive_credentials");
    if (!credsStr) {
      console.log("No creds");
      return;
    }
    
    let credsJson = credsStr;
    if (!credsStr.trim().startsWith("{")) {
      credsJson = decryptString(credsStr);
    }
    
    const credentials = JSON.parse(credsJson);
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/drive"],
    });
    
    const driveClient = google.drive({ version: "v3", auth });
    
    const about = await driveClient.about.get({ fields: "*" });
    console.log(JSON.stringify(about.data, null, 2));
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
