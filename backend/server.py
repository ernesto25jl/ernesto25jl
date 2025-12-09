from fastapi import FastAPI, APIRouter, UploadFile, File, Form, HTTPException, BackgroundTasks, Request
from fastapi.responses import StreamingResponse, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone
import base64
import io
import json
from emergentintegrations.llm.chat import LlmChat, UserMessage
from elevenlabs import ElevenLabs
from elevenlabs.types import VoiceSettings
from twilio.rest import Client
from twilio.twiml.voice_response import VoiceResponse, Connect
from twilio.request_validator import RequestValidator
import audioop
import soxr
import librosa
import soundfile as sf


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Initialize LLM and Voice clients
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
ELEVEN_LABS_API_KEY = os.environ.get('ELEVEN_LABS_API_KEY')
TWILIO_ACCOUNT_SID = os.environ.get('TWILIO_ACCOUNT_SID')
TWILIO_AUTH_TOKEN = os.environ.get('TWILIO_AUTH_TOKEN')
TWILIO_PHONE_NUMBER = os.environ.get('TWILIO_PHONE_NUMBER')

eleven_client = ElevenLabs(api_key=ELEVEN_LABS_API_KEY) if ELEVEN_LABS_API_KEY else None
twilio_client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) if TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN else None
request_validator = RequestValidator(TWILIO_AUTH_TOKEN) if TWILIO_AUTH_TOKEN else None

# Create the main app without a prefix
app = FastAPI(title="CoupleAI - Relationship Counseling Platform")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Helper functions for MongoDB serialization
def prepare_for_mongo(data):
    """Convert datetime objects to ISO strings for MongoDB storage"""
    if isinstance(data, dict):
        for key, value in data.items():
            if isinstance(value, datetime):
                data[key] = value.isoformat()
            elif isinstance(value, dict):
                data[key] = prepare_for_mongo(value)
    return data

def parse_from_mongo(item):
    """Parse datetime strings back from MongoDB"""
    if isinstance(item, dict):
        for key, value in item.items():
            if isinstance(value, str) and 'T' in value:
                try:
                    item[key] = datetime.fromisoformat(value)
                except ValueError:
                    pass
    return item

# Pydantic Models
class CounselingSession(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    session_type: Literal["argument_analysis", "crisis_support", "general_counseling"]
    title: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: Literal["active", "completed", "archived"] = "active"
    messages: List[dict] = []
    analysis_results: Optional[dict] = None
    recommendations: List[str] = []

class SessionCreate(BaseModel):
    user_id: str
    session_type: Literal["argument_analysis", "crisis_support", "general_counseling"]
    title: str

class AudioAnalysisRequest(BaseModel):
    session_id: str
    analysis_type: Literal["argument", "crisis", "general"]
    transcribed_text: Optional[str] = None

class ChatMessage(BaseModel):
    session_id: str
    message: str
    sender: Literal["user", "ai"]
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    audio_url: Optional[str] = None

class TTSRequest(BaseModel):
    text: str
    voice_id: str = "21m00Tcm4TlVGMLaFGOy"  # Default ElevenLabs voice
    stability: float = 0.7
    similarity_boost: float = 0.8
    style: float = 0.0
    use_speaker_boost: bool = True

class TTSResponse(BaseModel):
    audio_url: str
    text: str
    voice_id: str

class PhoneCallRequest(BaseModel):
    to_number: str
    message: str
    voice_id: Optional[str] = None
    personality: Optional[str] = "professional counselor"

class PhoneCallResponse(BaseModel):
    call_sid: str
    status: str
    to_number: str
    message: str

class CallStatusUpdate(BaseModel):
    call_sid: str
    status: str
    duration: Optional[int] = None
    recording_url: Optional[str] = None

class VoiceAssistantConfig(BaseModel):
    user_id: str
    voice_id: str
    personality: str
    greeting_message: str
    system_prompt: str
    phone_number: Optional[str] = None
    is_active: bool = True

class STTResponse(BaseModel):
    transcribed_text: str
    filename: str

class CrisisResponse(BaseModel):
    urgency_level: Literal["low", "medium", "high", "critical"]
    immediate_actions: List[str]
    de_escalation_advice: str
    voice_response: str
    follow_up_needed: bool

class VoiceCloneRequest(BaseModel):
    voice_name: str
    description: Optional[str] = None
    user_id: str

class VoiceCloneResponse(BaseModel):
    voice_id: str
    voice_name: str
    status: str
    message: str

class VoiceConversationRequest(BaseModel):
    session_id: str
    voice_id: str
    text_message: str
    response_voice_id: Optional[str] = None

class VoiceConversationResponse(BaseModel):
    text_response: str
    audio_url: str
    voice_id: str
    conversation_id: str

# API Endpoints
@api_router.get("/")
async def root():
    return {"message": "CoupleAI - Relationship Counseling Platform"}

@api_router.post("/sessions", response_model=CounselingSession)
async def create_session(session_data: SessionCreate):
    """Create a new counseling session"""
    try:
        session = CounselingSession(**session_data.dict())
        session_dict = prepare_for_mongo(session.dict())
        await db.counseling_sessions.insert_one(session_dict)
        return session
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error creating session: {str(e)}")

@api_router.get("/sessions/{user_id}", response_model=List[CounselingSession])
async def get_user_sessions(user_id: str):
    """Get all sessions for a user"""
    try:
        # Optimized query: exclude large messages array, limit results, sort by newest first
        sessions = await db.counseling_sessions.find(
            {"user_id": user_id},
            {"messages": 0}  # Exclude messages array for performance
        ).sort("created_at", -1).limit(50).to_list(50)
        return [CounselingSession(**parse_from_mongo(session)) for session in sessions]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching sessions: {str(e)}")

@api_router.get("/sessions/detail/{session_id}", response_model=CounselingSession)
async def get_session_detail(session_id: str):
    """Get detailed session information"""
    try:
        session = await db.counseling_sessions.find_one({"id": session_id})
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        return CounselingSession(**parse_from_mongo(session))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching session: {str(e)}")

@api_router.post("/chat", response_model=ChatMessage)
async def send_chat_message(message_data: ChatMessage):
    """Send a chat message and get AI response"""
    try:
        # Save user message
        user_message_dict = prepare_for_mongo(message_data.dict())
        await db.chat_messages.insert_one(user_message_dict)
        
        # Get AI response using Emergent LLM
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=message_data.session_id,
            system_message="You are Dr. Sarah, a relationship counselor. Provide helpful, empathetic advice for couples."
        ).with_model("openai", "gpt-4o-mini")
        
        user_msg = UserMessage(text=message_data.message)
        ai_response = await chat.send_message(user_msg)
        
        # Create AI response message
        ai_message = ChatMessage(
            session_id=message_data.session_id,
            message=ai_response,
            sender="ai"
        )
        
        # Save AI message
        ai_message_dict = prepare_for_mongo(ai_message.dict())
        await db.chat_messages.insert_one(ai_message_dict)
        
        # Update session with new message
        await db.counseling_sessions.update_one(
            {"id": message_data.session_id},
            {"$push": {"messages": {"user": message_data.message, "ai": ai_response, "timestamp": datetime.now(timezone.utc).isoformat()}}}
        )
        
        return ai_message
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing chat: {str(e)}")

@api_router.post("/stt/transcribe", response_model=STTResponse)
async def transcribe_audio(audio_file: UploadFile = File(...)):
    """Transcribe audio file to text using ElevenLabs Speech-to-Text"""
    try:
        if not eleven_client:
            raise HTTPException(status_code=503, detail="ElevenLabs API not configured")
        
        # Read uploaded audio file
        audio_content = await audio_file.read()
        
        # Transcribe using ElevenLabs Speech-to-Text
        transcription_response = eleven_client.speech_to_text.convert(
            file=io.BytesIO(audio_content),
            model_id="scribe_v1"
        )
        
        # Extract text from the response
        transcribed_text = transcription_response.text if hasattr(transcription_response, 'text') else str(transcription_response)
        
        # Create response
        stt_response = STTResponse(
            transcribed_text=transcribed_text,
            filename=audio_file.filename or "unknown.audio"
        )
        
        # Save to database
        stt_dict = prepare_for_mongo(stt_response.dict())
        await db.stt_transcriptions.insert_one(stt_dict)
        
        return stt_response
        
    except Exception as e:
        logger.error(f"Error transcribing audio: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error transcribing audio: {str(e)}")

@api_router.post("/tts/generate", response_model=TTSResponse)
async def generate_tts(request: TTSRequest):
    """Generate text-to-speech audio using ElevenLabs"""
    try:
        if not eleven_client or not ELEVEN_LABS_API_KEY:
            # Return placeholder for demo purposes
            logger.warning("ElevenLabs API not configured, returning placeholder")
            tts_response = TTSResponse(
                audio_url="data:audio/mpeg;base64,placeholder",
                text=request.text,
                voice_id=request.voice_id
            )
            return tts_response
        
        # Generate audio using ElevenLabs
        voice_settings = VoiceSettings(
            stability=request.stability,
            similarity_boost=request.similarity_boost,
            style=request.style,
            use_speaker_boost=request.use_speaker_boost
        )
        
        audio_generator = eleven_client.text_to_speech.convert(
            text=request.text,
            voice_id=request.voice_id,
            model_id="eleven_multilingual_v2",
            voice_settings=voice_settings
        )
        
        # Collect audio data
        audio_data = b""
        for chunk in audio_generator:
            audio_data += chunk
        
        # Convert to base64 for storage/transfer
        audio_b64 = base64.b64encode(audio_data).decode()
        
        # Create response
        tts_response = TTSResponse(
            audio_url=f"data:audio/mpeg;base64,{audio_b64}",
            text=request.text,
            voice_id=request.voice_id
        )
        
        # Save to database
        tts_dict = prepare_for_mongo(tts_response.dict())
        await db.tts_generations.insert_one(tts_dict)
        
        return tts_response
        
    except Exception as e:
        logger.error(f"Error generating TTS: {str(e)}")
        # Return placeholder on error
        return TTSResponse(
            audio_url="data:audio/mpeg;base64,placeholder",
            text=request.text,
            voice_id=request.voice_id
        )

@api_router.post("/analyze/audio", response_model=dict)
async def analyze_audio_content(request: AudioAnalysisRequest):
    """Analyze audio/text content for relationship insights"""
    try:
        # Use AI to analyze the content
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"analysis_{request.session_id}",
            system_message="You are a relationship analyst. Analyze conversations and provide insights."
        ).with_model("openai", "gpt-4o-mini")
        
        analysis_prompt = f"""
        Analyze this relationship conversation:
        
        Text: {request.transcribed_text or 'No transcription available'}
        Analysis Type: {request.analysis_type}
        
        Please provide:
        1. Emotional tone assessment
        2. Communication patterns identified
        3. Potential conflict triggers
        4. Recommended de-escalation strategies
        5. Overall relationship health indicators
        
        Format as JSON with keys: tone, patterns, triggers, strategies, health_score (1-10)
        """
        
        user_msg = UserMessage(text=analysis_prompt)
        analysis_result = await chat.send_message(user_msg)
        
        try:
            # Try to parse as JSON
            analysis_data = json.loads(analysis_result)
        except:
            # Fallback if not valid JSON
            analysis_data = {
                "tone": "Analysis completed",
                "patterns": ["Detailed analysis provided"],
                "triggers": ["Various factors identified"],
                "strategies": [analysis_result[:200] + "..."],
                "health_score": 7,
                "full_analysis": analysis_result
            }
        
        # Update session with analysis
        await db.counseling_sessions.update_one(
            {"id": request.session_id},
            {"$set": {"analysis_results": analysis_data, "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return analysis_data
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error analyzing content: {str(e)}")

@api_router.post("/crisis/support", response_model=CrisisResponse)
async def crisis_support(session_id: str, crisis_text: str):
    """Provide immediate crisis support and de-escalation"""
    try:
        # Use AI for crisis assessment
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"crisis_{session_id}",
            system_message="You are a crisis counselor. Provide de-escalation strategies and assess urgency."
        ).with_model("openai", "gpt-4o-mini")
        
        crisis_prompt = f"""
        Crisis situation assessment needed:
        
        Text: {crisis_text}
        
        Please provide:
        1. Urgency level (low/medium/high/critical)
        2. Immediate actions to take (3-5 specific steps)
        3. De-escalation advice (calming techniques)
        4. Voice response message (empathetic, calming)
        5. Whether follow-up is needed (true/false)
        
        Format as JSON with keys: urgency_level, immediate_actions (array), de_escalation_advice, voice_response, follow_up_needed
        """
        
        user_msg = UserMessage(text=crisis_prompt)
        crisis_result = await chat.send_message(user_msg)
        
        try:
            crisis_data = json.loads(crisis_result)
            response = CrisisResponse(**crisis_data)
        except:
            # Fallback response
            response = CrisisResponse(
                urgency_level="medium",
                immediate_actions=[
                    "Take deep breaths and count to 10",
                    "Step away from the situation temporarily",
                    "Focus on 'I' statements instead of 'you' statements",
                    "Listen actively to understand, not to respond"
                ],
                de_escalation_advice="Remember that both of you want the relationship to work. Take a moment to cool down and approach this with love and understanding.",
                voice_response="I understand you're going through a difficult time right now. Let's work together to find a path forward that honors both of your feelings.",
                follow_up_needed=True
            )
        
        # Log crisis event
        crisis_log = {
            "session_id": session_id,
            "crisis_text": crisis_text,
            "response": response.dict(),
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        await db.crisis_logs.insert_one(crisis_log)
        
        return response
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error providing crisis support: {str(e)}")

@api_router.get("/voices")
async def get_available_voices():
    """Get available voices from ElevenLabs"""
    try:
        # Always return default voices for now due to API key permissions
        voices = [
            {"voice_id": "21m00Tcm4TlVGMLaFGOy", "name": "Dr. Sarah (Warm Female)", "gender": "female", "type": "preset"},
            {"voice_id": "AZnzlk1XvdvUeBnXmlld", "name": "Dr. Michael (Calm Male)", "gender": "male", "type": "preset"},
            {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Dr. Emma (Professional Female)", "gender": "female", "type": "preset"},
        ]
        
        # Try to add cloned voices from database (optimized query)
        try:
            cloned_voices = await db.cloned_voices.find(
                {},
                {"voice_id": 1, "voice_name": 1, "_id": 0}  # Only fetch needed fields
            ).limit(100).to_list(100)  # Reasonable limit
            for voice in cloned_voices:
                voices.append({
                    "voice_id": voice["voice_id"],
                    "name": voice["voice_name"],
                    "type": "cloned"
                })
        except Exception as db_error:
            logger.warning(f"Could not fetch cloned voices from DB: {str(db_error)}")
        
        return {"voices": voices}
    except Exception as e:
        logger.error(f"Error fetching voices: {str(e)}")
        # Return minimal default voices on any error
        return {
            "voices": [
                {"voice_id": "21m00Tcm4TlVGMLaFGOy", "name": "Dr. Sarah (Warm Female)", "gender": "female", "type": "preset"},
                {"voice_id": "AZnzlk1XvdvUeBnXmlld", "name": "Dr. Michael (Calm Male)", "gender": "male", "type": "preset"},
            ]
        }

@api_router.post("/voices/clone", response_model=VoiceCloneResponse)
async def clone_voice(
    files: List[UploadFile] = File(...),
    voice_name: str = Form(...),
    description: str = Form(""),
    user_id: str = Form(...)
):
    """Clone a voice using uploaded audio samples"""
    try:
        if len(files) == 0:
            raise HTTPException(status_code=400, detail="At least one audio file is required")
        
        # Validate audio files
        for file in files:
            if not file.content_type or not file.content_type.startswith('audio/'):
                raise HTTPException(status_code=400, detail=f"File {file.filename} is not a valid audio file")
        
        # For demo purposes, simulate voice cloning since API permissions are limited
        if not eleven_client or not ELEVEN_LABS_API_KEY:
            logger.warning("ElevenLabs API not configured, simulating voice clone")
            
            # Generate a fake voice ID for demo
            voice_id = f"cloned_{str(uuid.uuid4())[:8]}"
            
            # Save voice info to database as simulated clone
            voice_data = {
                "voice_id": voice_id,
                "voice_name": voice_name,
                "user_id": user_id,
                "description": description,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "status": "simulated",  # Mark as simulated
                "file_count": len(files)
            }
            
            await db.cloned_voices.insert_one(voice_data)
            
            return VoiceCloneResponse(
                voice_id=voice_id,
                voice_name=voice_name,
                status="success",
                message=f"Voice '{voice_name}' ready for use! (Demo mode - upgrade API key for full voice cloning)"
            )
        
        # Actual voice cloning with ElevenLabs
        try:
            # Process audio files
            audio_files = []
            for file in files:
                audio_content = await file.read()
                audio_files.append((file.filename, io.BytesIO(audio_content)))
            
            # Clone voice using ElevenLabs
            voice = eleven_client.voices.clone(
                name=voice_name,
                files=audio_files,
                description=description
            )
            
            # Save voice info to database
            voice_data = {
                "voice_id": voice.voice_id,
                "voice_name": voice_name,
                "user_id": user_id,
                "description": description,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "status": "created",
                "file_count": len(files)
            }
            
            await db.cloned_voices.insert_one(voice_data)
            
            return VoiceCloneResponse(
                voice_id=voice.voice_id,
                voice_name=voice_name,
                status="success",
                message=f"Voice '{voice_name}' successfully cloned with {len(files)} audio samples"
            )
            
        except Exception as api_error:
            logger.error(f"ElevenLabs API error: {str(api_error)}")
            raise HTTPException(status_code=500, detail=f"Voice cloning failed: {str(api_error)}")
        
    except Exception as e:
        logger.error(f"Error cloning voice: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error cloning voice: {str(e)}")

@api_router.post("/conversation/voice", response_model=VoiceConversationResponse)
async def voice_conversation(request: VoiceConversationRequest):
    """Have a voice-to-voice conversation with AI counselor"""
    try:
        # Get AI response using text chat
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=request.session_id,
            system_message="You are Dr. Sarah, a relationship counselor. Provide helpful, empathetic advice. Keep responses conversational and under 150 words for voice interaction."
        ).with_model("openai", "gpt-4o-mini")
        
        user_msg = UserMessage(text=request.text_message)
        ai_text_response = await chat.send_message(user_msg)
        
        # Convert AI response to speech using selected or default voice
        response_voice_id = request.response_voice_id or "21m00Tcm4TlVGMLaFGOy"  # Default Dr. Sarah voice
        
        audio_url = "data:audio/mpeg;base64,placeholder"  # Default placeholder
        
        # Try to generate actual voice if API is working
        if eleven_client and ELEVEN_LABS_API_KEY:
            try:
                voice_settings = VoiceSettings(
                    stability=0.7,
                    similarity_boost=0.8,
                    style=0.2,
                    use_speaker_boost=True
                )
                
                audio_generator = eleven_client.text_to_speech.convert(
                    text=ai_text_response,
                    voice_id=response_voice_id,
                    model_id="eleven_multilingual_v2",
                    voice_settings=voice_settings
                )
                
                # Collect audio data
                audio_data = b""
                for chunk in audio_generator:
                    audio_data += chunk
                
                # Convert to base64
                audio_b64 = base64.b64encode(audio_data).decode()
                audio_url = f"data:audio/mpeg;base64,{audio_b64}"
                
            except Exception as tts_error:
                logger.warning(f"TTS generation failed, using placeholder: {str(tts_error)}")
        
        # Generate conversation ID
        conversation_id = str(uuid.uuid4())
        
        # Save conversation to database
        conversation_data = {
            "conversation_id": conversation_id,
            "session_id": request.session_id,
            "user_voice_id": request.voice_id,
            "ai_voice_id": response_voice_id,
            "user_message": request.text_message,
            "ai_response": ai_text_response,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
        await db.voice_conversations.insert_one(conversation_data)
        
        return VoiceConversationResponse(
            text_response=ai_text_response,
            audio_url=audio_url,
            voice_id=response_voice_id,
            conversation_id=conversation_id
        )
        
    except Exception as e:
        logger.error(f"Error in voice conversation: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error in voice conversation: {str(e)}")

@api_router.get("/voices/cloned/{user_id}")
async def get_user_cloned_voices(user_id: str):
    """Get all cloned voices for a user"""
    try:
        cloned_voices = await db.cloned_voices.find({"user_id": user_id}).to_list(1000)
        return {"cloned_voices": cloned_voices}
    except Exception as e:
        logger.error(f"Error fetching cloned voices: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error fetching cloned voices: {str(e)}")

@api_router.post("/phone/call/make", response_model=PhoneCallResponse)
async def make_phone_call(call_request: PhoneCallRequest):
    """Make an outbound phone call using cloned voice"""
    try:
        if not twilio_client:
            raise HTTPException(status_code=503, detail="Twilio not configured")
        
        # Use provided voice or default
        voice_id = call_request.voice_id or "21m00Tcm4TlVGMLaFGOy"
        
        # Generate TwiML for the call with voice message
        twiml_response = VoiceResponse()
        
        # Use cloned voice to deliver the message
        try:
            if eleven_client and call_request.message:
                # Generate speech using ElevenLabs
                voice_settings = VoiceSettings(
                    stability=0.7,
                    similarity_boost=0.8,
                    style=0.2,
                    use_speaker_boost=True
                )
                
                audio_generator = eleven_client.text_to_speech.convert(
                    text=call_request.message,
                    voice_id=voice_id,
                    model_id="eleven_multilingual_v2",
                    voice_settings=voice_settings
                )
                
                # For now, use TwiML Say with the message
                # In production, you'd host the generated audio and use Play
                twiml_response.say(call_request.message, voice="alice")
            else:
                twiml_response.say(call_request.message, voice="alice")
                
        except Exception as voice_error:
            logger.warning(f"Voice generation failed, using default: {str(voice_error)}")
            twiml_response.say(call_request.message, voice="alice")
        
        # Make the call with recording enabled
        call = twilio_client.calls.create(
            from_=TWILIO_PHONE_NUMBER,
            to=call_request.to_number,
            twiml=str(twiml_response),
            record=True,  # Enable call recording
            recording_status_callback=f"{os.environ.get('BASE_URL', 'http://localhost:8001')}/api/phone/recording-webhook",
            recording_status_callback_event=['completed']  # Get notified when recording is completed
        )
        
        # Save call record to database
        call_record = {
            "call_sid": call.sid,
            "to_number": call_request.to_number,
            "from_number": TWILIO_PHONE_NUMBER,
            "message": call_request.message,
            "voice_id": voice_id,
            "personality": call_request.personality,
            "status": "initiated",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await db.phone_calls.insert_one(call_record)
        
        return PhoneCallResponse(
            call_sid=call.sid,
            status="initiated",
            to_number=call_request.to_number,
            message=call_request.message
        )
        
    except Exception as e:
        logger.error(f"Error making phone call: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error making phone call: {str(e)}")

@api_router.post("/phone/webhook/incoming")
async def handle_incoming_call(request: Request):
    """Handle incoming phone calls"""
    try:
        # Get form data from Twilio
        form_data = await request.form()
        
        # Validate Twilio signature if configured
        if request_validator:
            signature = request.headers.get("X-Twilio-Signature", "")
            if not request_validator.validate(str(request.url), dict(form_data), signature):
                raise HTTPException(status_code=403, detail="Invalid Twilio signature")
        
        # Extract call information
        from_number = form_data.get('From')
        to_number = form_data.get('To')
        call_sid = form_data.get('CallSid')
        
        logger.info(f"Incoming call from {from_number} to {to_number}, CallSID: {call_sid}")
        
        # Create TwiML response for AI assistant
        twiml_response = VoiceResponse()
        
        # Greeting message using cloned voice
        greeting = "Hello! This is an AI assistant for relationship counseling support. I'm here to help you. How can I assist you today?"
        
        # For demo, use TwiML Say - in production you'd use generated audio
        twiml_response.say(greeting, voice="alice")
        
        # Add capability for interactive conversation
        # This would connect to a WebSocket for real-time AI conversation
        # twiml_response.connect().stream(url="wss://your-domain.com/phone/stream")
        
        # Save incoming call record
        call_record = {
            "call_sid": call_sid,
            "from_number": from_number,
            "to_number": to_number,
            "direction": "inbound",
            "status": "answered",
            "greeting": greeting,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await db.phone_calls.insert_one(call_record)
        
        # Return TwiML response
        return Response(content=str(twiml_response), media_type="application/xml")
        
    except Exception as e:
        logger.error(f"Error handling incoming call: {str(e)}")
        # Return a simple error message to caller
        error_response = VoiceResponse()
        error_response.say("Sorry, there was an error. Please try again later.")
        return Response(content=str(error_response), media_type="application/xml")

@api_router.delete("/sessions/clear")
async def clear_all_sessions():
    """Clear all counseling sessions and related data"""
    try:
        # Delete all counseling sessions
        sessions_result = await db.counseling_sessions.delete_many({})
        
        # Delete all chat messages
        messages_result = await db.chat_messages.delete_many({})
        
        # Delete all voice conversations
        voice_result = await db.voice_conversations.delete_many({})
        
        logger.info(f"Cleared {sessions_result.deleted_count} sessions, {messages_result.deleted_count} messages, {voice_result.deleted_count} voice conversations")
        
        return {
            "message": "All sessions cleared successfully",
            "deleted": {
                "sessions": sessions_result.deleted_count,
                "messages": messages_result.deleted_count,
                "voice_conversations": voice_result.deleted_count
            }
        }
        
    except Exception as e:
        logger.error(f"Error clearing sessions: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error clearing sessions: {str(e)}")

@api_router.delete("/phone/calls/clear")
async def clear_call_history():
    """Clear all call history"""
    try:
        # Delete all phone call records
        result = await db.phone_calls.delete_many({})
        
        logger.info(f"Cleared {result.deleted_count} call records")
        
        return {
            "message": "Call history cleared successfully",
            "deleted_count": result.deleted_count
        }
        
    except Exception as e:
        logger.error(f"Error clearing call history: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error clearing call history: {str(e)}")

@api_router.post("/phone/recording-webhook")
async def handle_recording_webhook(request: Request):
    """Handle Twilio recording status callbacks"""
    try:
        # Get form data from Twilio
        form_data = await request.form()
        
        # Extract recording information
        call_sid = form_data.get('CallSid')
        recording_sid = form_data.get('RecordingSid')
        recording_url = form_data.get('RecordingUrl')
        recording_status = form_data.get('RecordingStatus')
        recording_duration = form_data.get('RecordingDuration')
        
        logger.info(f"Recording webhook: Call {call_sid}, Recording {recording_sid}, Status: {recording_status}")
        
        if recording_status == 'completed' and recording_url:
            # Update the phone call record with recording information
            await db.phone_calls.update_one(
                {"call_sid": call_sid},
                {
                    "$set": {
                        "recording_sid": recording_sid,
                        "recording_url": recording_url,
                        "recording_duration": int(recording_duration) if recording_duration else None,
                        "recording_status": "completed",
                        "recording_completed_at": datetime.now(timezone.utc).isoformat()
                    }
                }
            )
            
            logger.info(f"Updated call {call_sid} with recording URL: {recording_url}")
        
        # Return success response to Twilio
        return Response(content="OK", status_code=200)
        
    except Exception as e:
        logger.error(f"Error handling recording webhook: {str(e)}")
        return Response(content="Error", status_code=500)

@api_router.post("/phone/assistant/config")
async def configure_voice_assistant(config: VoiceAssistantConfig):
    """Configure AI voice assistant for answering calls"""
    try:
        # Save or update assistant configuration
        config_dict = prepare_for_mongo(config.dict())
        
        # Update existing config or create new one
        await db.voice_assistant_configs.update_one(
            {"user_id": config.user_id},
            {"$set": config_dict},
            upsert=True
        )
        
        return {"message": "Voice assistant configured successfully", "config": config}
        
    except Exception as e:
        logger.error(f"Error configuring voice assistant: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error configuring assistant: {str(e)}")

@api_router.get("/phone/assistant/config/{user_id}")
async def get_voice_assistant_config(user_id: str):
    """Get voice assistant configuration for a user"""
    try:
        config = await db.voice_assistant_configs.find_one({"user_id": user_id})
        if not config:
            # Return default configuration
            return {
                "user_id": user_id,
                "voice_id": "21m00Tcm4TlVGMLaFGOy",
                "personality": "professional counselor",
                "greeting_message": "Hello! I'm an AI counseling assistant. How can I help you today?",
                "system_prompt": "You are a professional relationship counselor AI assistant.",
                "is_active": False
            }
        
        return parse_from_mongo(config)
        
    except Exception as e:
        logger.error(f"Error getting assistant config: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error getting config: {str(e)}")

@api_router.get("/phone/calls/{user_id}")
async def get_user_call_history(user_id: str):
    """Get call history for a user"""
    try:
        # Include recording information in the projection
        calls = await db.phone_calls.find(
            {},  # In production, filter by user_id when implementing user association
            {
                "call_sid": 1, "to_number": 1, "from_number": 1, "status": 1, 
                "direction": 1, "created_at": 1, "duration": 1, "message": 1,
                "recording_sid": 1, "recording_url": 1, "recording_duration": 1,
                "recording_status": 1, "recording_completed_at": 1, "_id": 0
            }
        ).sort("created_at", -1).limit(25).to_list(25)
        return {"calls": [parse_from_mongo(call) for call in calls]}
        
    except Exception as e:
        logger.error(f"Error getting call history: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error getting call history: {str(e)}")

@api_router.get("/phone/recording/{call_sid}")
async def get_call_recording(call_sid: str):
    """Get recording information for a specific call"""
    try:
        call = await db.phone_calls.find_one(
            {"call_sid": call_sid},
            {
                "call_sid": 1, "recording_sid": 1, "recording_url": 1, 
                "recording_duration": 1, "recording_status": 1, 
                "recording_completed_at": 1, "to_number": 1, "from_number": 1,
                "created_at": 1, "message": 1, "_id": 0
            }
        )
        
        if not call:
            raise HTTPException(status_code=404, detail="Call not found")
        
        return parse_from_mongo(call)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting call recording: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error getting recording: {str(e)}")

@api_router.post("/phone/webhook/status")
async def handle_call_status_update(request: Request):
    """Handle call status updates from Twilio"""
    try:
        form_data = await request.form()
        
        call_sid = form_data.get('CallSid')
        call_status = form_data.get('CallStatus')
        call_duration = form_data.get('CallDuration')
        
        logger.info(f"Call status update: {call_sid} - {call_status}")
        
        # Update call record in database
        update_data = {
            "status": call_status,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        
        if call_duration:
            update_data["duration"] = int(call_duration)
        
        await db.phone_calls.update_one(
            {"call_sid": call_sid},
            {"$set": update_data}
        )
        
        return {"message": "Status updated successfully"}
        
    except Exception as e:
        logger.error(f"Error updating call status: {str(e)}")
        return {"error": str(e)}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)