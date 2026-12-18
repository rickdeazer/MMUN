import mongoose from "mongoose"
import { startFeedScoreCron } from "../cron/feedScoreJob.js";
import { startMarketingNotificationsCron } from "../cron/marketingNotificationsJob.js";
import { startSmartReminderScheduler } from "../Controllers/ai_notifications/smartReminderEngine.js";
import dotenv from "dotenv"
dotenv.config()


mongoose.set("bufferCommands", false);

const connectionDb = async ()=>{
    if (!process.env.DATABASE_URL) {
        console.warn("DATABASE_URL not set — running without MongoDB connection");
        return;
    }
    try {
        await mongoose.connect(process.env.DATABASE_URL);
        console.log("Database connected");
        startFeedScoreCron(); 
        startMarketingNotificationsCron();
        startSmartReminderScheduler();
    } catch (error) {
        console.warn("MongoDB not connected — some features may not work:", error.message);
    }
}
export default connectionDb;