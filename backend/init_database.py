"""
Database initialization script to create indexes for optimal performance
Run this once after deployment to set up database indexes
"""
import asyncio
import os
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

async def create_database_indexes():
    """Create database indexes for optimal query performance"""
    load_dotenv()
    
    # Connect to MongoDB
    mongo_url = os.environ['MONGO_URL']
    db_name = os.environ['DB_NAME']
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
    
    print("Creating database indexes for optimal performance...")
    
    try:
        # Counseling sessions indexes
        await db.counseling_sessions.create_index([("user_id", 1), ("created_at", -1)])
        await db.counseling_sessions.create_index([("id", 1)], unique=True)
        print("✅ Created indexes for counseling_sessions")
        
        # Chat messages indexes  
        await db.chat_messages.create_index([("session_id", 1), ("timestamp", -1)])
        print("✅ Created indexes for chat_messages")
        
        # Cloned voices indexes
        await db.cloned_voices.create_index([("user_id", 1)])
        await db.cloned_voices.create_index([("voice_id", 1)], unique=True)
        print("✅ Created indexes for cloned_voices")
        
        # Phone calls indexes
        await db.phone_calls.create_index([("call_sid", 1)], unique=True)
        await db.phone_calls.create_index([("created_at", -1)])
        await db.phone_calls.create_index([("from_number", 1), ("to_number", 1)])
        print("✅ Created indexes for phone_calls")
        
        # Voice conversations indexes
        await db.voice_conversations.create_index([("session_id", 1), ("timestamp", -1)])
        await db.voice_conversations.create_index([("conversation_id", 1)], unique=True)
        print("✅ Created indexes for voice_conversations")
        
        # Voice assistant configs indexes
        await db.voice_assistant_configs.create_index([("user_id", 1)], unique=True)
        print("✅ Created indexes for voice_assistant_configs")
        
        print("\n🎉 All database indexes created successfully!")
        print("Your CoupleAI app is now optimized for production performance.")
        
    except Exception as e:
        print(f"❌ Error creating indexes: {str(e)}")
    
    finally:
        client.close()

if __name__ == "__main__":
    asyncio.run(create_database_indexes())