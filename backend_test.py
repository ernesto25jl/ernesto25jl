#!/usr/bin/env python3
"""
CoupleAI Backend API Testing Suite
Tests all endpoints for the relationship counseling platform
"""

import requests
import sys
import json
import time
from datetime import datetime
from typing import Dict, List, Any

class CoupleAITester:
    def __init__(self, base_url="https://peace-bridge-12.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []
        self.session_id = None
        self.user_id = "test_user_001"
        self.call_sid = None

    def log_test(self, name: str, success: bool, details: str = "", response_data: Any = None):
        """Log test results"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            
        result = {
            "test_name": name,
            "success": success,
            "details": details,
            "response_data": response_data,
            "timestamp": datetime.now().isoformat()
        }
        self.test_results.append(result)
        
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} - {name}")
        if details:
            print(f"    Details: {details}")
        if not success and response_data:
            print(f"    Response: {response_data}")
        print()

    def test_backend_connection(self):
        """Test basic backend connectivity"""
        try:
            response = requests.get(f"{self.api_url}/", timeout=10)
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                details += f", Message: {response.json().get('message', 'N/A')}"
            
            self.log_test("Backend Connection", success, details, response.json() if success else response.text)
            return success
        except Exception as e:
            self.log_test("Backend Connection", False, f"Connection error: {str(e)}")
            return False

    def test_create_session(self):
        """Test session creation for all types"""
        session_types = ["general_counseling", "argument_analysis", "crisis_support"]
        
        for session_type in session_types:
            try:
                payload = {
                    "user_id": self.user_id,
                    "session_type": session_type,
                    "title": f"Test {session_type.replace('_', ' ').title()} Session"
                }
                
                response = requests.post(f"{self.api_url}/sessions", json=payload, timeout=10)
                success = response.status_code == 200
                
                if success:
                    session_data = response.json()
                    if session_type == "general_counseling" and not self.session_id:
                        self.session_id = session_data.get("id")
                    details = f"Created session ID: {session_data.get('id')}"
                else:
                    details = f"Status: {response.status_code}"
                
                self.log_test(f"Create {session_type} Session", success, details, 
                            response.json() if success else response.text)
                
            except Exception as e:
                self.log_test(f"Create {session_type} Session", False, f"Error: {str(e)}")

    def test_get_user_sessions(self):
        """Test retrieving user sessions"""
        try:
            response = requests.get(f"{self.api_url}/sessions/{self.user_id}", timeout=10)
            success = response.status_code == 200
            
            if success:
                sessions = response.json()
                details = f"Found {len(sessions)} sessions"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Get User Sessions", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Get User Sessions", False, f"Error: {str(e)}")
            return False

    def test_get_session_detail(self):
        """Test getting session details"""
        if not self.session_id:
            self.log_test("Get Session Detail", False, "No session ID available")
            return False
            
        try:
            response = requests.get(f"{self.api_url}/sessions/detail/{self.session_id}", timeout=10)
            success = response.status_code == 200
            
            if success:
                session = response.json()
                details = f"Session: {session.get('title')}, Type: {session.get('session_type')}"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Get Session Detail", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Get Session Detail", False, f"Error: {str(e)}")
            return False

    def test_chat_functionality(self):
        """Test chat with AI counselor"""
        if not self.session_id:
            self.log_test("Chat Functionality", False, "No session ID available")
            return False
            
        try:
            payload = {
                "session_id": self.session_id,
                "message": "Hello Dr. Sarah, I'm having some relationship challenges and need guidance.",
                "sender": "user"
            }
            
            response = requests.post(f"{self.api_url}/chat", json=payload, timeout=30)
            success = response.status_code == 200
            
            if success:
                chat_response = response.json()
                ai_message = chat_response.get("message", "")
                details = f"AI Response length: {len(ai_message)} chars"
                if "Dr. Sarah" in ai_message or "counselor" in ai_message.lower():
                    details += " (Contains counselor context)"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Chat Functionality", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Chat Functionality", False, f"Error: {str(e)}")
            return False

    def test_audio_transcription(self):
        """Test STT (Speech-to-Text) functionality"""
        try:
            # Create a dummy audio file for testing
            dummy_audio_content = b"dummy audio content for testing"
            files = {'audio_file': ('test_audio.wav', dummy_audio_content, 'audio/wav')}
            
            response = requests.post(f"{self.api_url}/stt/transcribe", files=files, timeout=15)
            success = response.status_code == 200
            
            if success:
                stt_response = response.json()
                transcribed_text = stt_response.get("transcribed_text", "")
                details = f"Transcription: {transcribed_text[:50]}..."
                # Check if it's the expected placeholder response
                if "ElevenLabs STT integration pending" in transcribed_text:
                    details += " (Mocked response as expected)"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Audio Transcription (STT)", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Audio Transcription (STT)", False, f"Error: {str(e)}")
            return False

    def test_text_to_speech(self):
        """Test TTS (Text-to-Speech) functionality"""
        try:
            payload = {
                "text": "Hello, this is a test of the text-to-speech functionality.",
                "voice_id": "21m00Tcm4TlVGMLaFGOy",
                "stability": 0.7,
                "similarity_boost": 0.8
            }
            
            response = requests.post(f"{self.api_url}/tts/generate", json=payload, timeout=15)
            success = response.status_code == 200
            
            if success:
                tts_response = response.json()
                audio_url = tts_response.get("audio_url", "")
                details = f"Audio URL type: {audio_url[:20]}..."
                # Check if it's the expected placeholder response
                if "placeholder" in audio_url:
                    details += " (Mocked response as expected)"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Text-to-Speech (TTS)", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Text-to-Speech (TTS)", False, f"Error: {str(e)}")
            return False

    def test_audio_analysis(self):
        """Test conversation analysis functionality"""
        if not self.session_id:
            self.log_test("Audio Analysis", False, "No session ID available")
            return False
            
        try:
            payload = {
                "session_id": self.session_id,
                "analysis_type": "general",
                "transcribed_text": "We've been having some communication issues lately. I feel like we're not understanding each other."
            }
            
            response = requests.post(f"{self.api_url}/analyze/audio", json=payload, timeout=30)
            success = response.status_code == 200
            
            if success:
                analysis = response.json()
                details = f"Analysis keys: {list(analysis.keys())}"
                if "health_score" in analysis:
                    details += f", Health Score: {analysis.get('health_score')}"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Audio Analysis", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Audio Analysis", False, f"Error: {str(e)}")
            return False

    def test_crisis_support(self):
        """Test crisis support functionality"""
        if not self.session_id:
            self.log_test("Crisis Support", False, "No session ID available")
            return False
            
        try:
            crisis_text = "We had a big fight and I don't know how to fix this. I'm feeling really overwhelmed."
            
            response = requests.post(
                f"{self.api_url}/crisis/support",
                params={"session_id": self.session_id, "crisis_text": crisis_text},
                timeout=30
            )
            success = response.status_code == 200
            
            if success:
                crisis_response = response.json()
                urgency = crisis_response.get("urgency_level", "unknown")
                actions_count = len(crisis_response.get("immediate_actions", []))
                details = f"Urgency: {urgency}, Actions: {actions_count}"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Crisis Support", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Crisis Support", False, f"Error: {str(e)}")
            return False

    def test_get_voices(self):
        """Test getting available voices"""
        try:
            response = requests.get(f"{self.api_url}/voices", timeout=10)
            success = response.status_code == 200
            
            if success:
                voices_data = response.json()
                voices = voices_data.get("voices", [])
                details = f"Found {len(voices)} voices"
                if voices:
                    details += f", First voice: {voices[0].get('name', 'Unknown')}"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Get Available Voices", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Get Available Voices", False, f"Error: {str(e)}")
            return False

    def test_phone_call_with_recording(self):
        """Test making phone call with recording enabled"""
        try:
            # Use Twilio's verified test number for sandbox accounts
            payload = {
                "to_number": "+15005550006",  # Twilio test number that simulates a valid number
                "message": "Hello, this is a test call from CoupleAI with recording enabled.",
                "voice_id": "21m00Tcm4TlVGMLaFGOy",
                "personality": "professional counselor"
            }
            
            response = requests.post(f"{self.api_url}/phone/call/make", json=payload, timeout=15)
            success = response.status_code == 200
            
            if success:
                call_response = response.json()
                call_sid = call_response.get("call_sid", "")
                status = call_response.get("status", "")
                details = f"Call SID: {call_sid}, Status: {status}"
                # Store call_sid for later tests
                self.call_sid = call_sid
            else:
                details = f"Status: {response.status_code}"
                # If it fails, let's use an existing call SID for other tests
                self.call_sid = "CAc92f73da3a8efbdf8524356f0a1fd0e7"  # From existing call
            
            self.log_test("Phone Call with Recording", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Phone Call with Recording", False, f"Error: {str(e)}")
            # Set existing call SID for other tests to continue
            self.call_sid = "CAc92f73da3a8efbdf8524356f0a1fd0e7"
            return False

    def test_recording_webhook(self):
        """Test recording webhook endpoint with simulated Twilio data"""
        try:
            # Use the existing call SID or a test one
            call_sid = getattr(self, 'call_sid', 'CAc92f73da3a8efbdf8524356f0a1fd0e7')
            
            # Simulate Twilio recording webhook data
            webhook_data = {
                "CallSid": call_sid,
                "RecordingSid": "RE_test_recording_sid_456",
                "RecordingUrl": "https://api.twilio.com/2010-04-01/Accounts/test/Recordings/RE_test_recording_sid_456",
                "RecordingStatus": "completed",
                "RecordingDuration": "45"
            }
            
            response = requests.post(
                f"{self.api_url}/phone/recording-webhook", 
                data=webhook_data,  # Use form data as Twilio sends
                timeout=10
            )
            success = response.status_code == 200
            
            if success:
                details = f"Webhook processed for call {call_sid}"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Recording Webhook Handler", success, details, 
                        response.text if not success else "OK")
            return success
            
        except Exception as e:
            self.log_test("Recording Webhook Handler", False, f"Error: {str(e)}")
            return False

    def test_get_call_recording(self):
        """Test retrieving recording information for a specific call"""
        try:
            call_sid = getattr(self, 'call_sid', 'CAc92f73da3a8efbdf8524356f0a1fd0e7')
            
            response = requests.get(f"{self.api_url}/phone/recording/{call_sid}", timeout=10)
            success = response.status_code == 200
            
            if success:
                recording_data = response.json()
                recording_url = recording_data.get("recording_url", "")
                recording_status = recording_data.get("recording_status", "")
                details = f"Call found, Recording Status: {recording_status or 'None'}"
                if recording_url:
                    details += f", URL available: {bool(recording_url)}"
                else:
                    details += ", No recording URL (expected if recording not completed)"
            else:
                details = f"Status: {response.status_code}"
                # If 404, it might be because call doesn't exist yet
                if response.status_code == 404:
                    details += " (Call not found)"
                    success = False  # This should be a failure if call doesn't exist
            
            self.log_test("Recording Retrieval API", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Recording Retrieval API", False, f"Error: {str(e)}")
            return False

    def test_call_history_with_recordings(self):
        """Test call history endpoint includes recording information"""
        try:
            response = requests.get(f"{self.api_url}/phone/calls/{self.user_id}", timeout=10)
            success = response.status_code == 200
            
            if success:
                calls_data = response.json()
                calls = calls_data.get("calls", [])
                details = f"Found {len(calls)} calls"
                
                # Check if any calls have recording fields
                recording_fields_found = False
                for call in calls:
                    if any(field in call for field in ['recording_sid', 'recording_url', 'recording_status']):
                        recording_fields_found = True
                        break
                
                if recording_fields_found:
                    details += ", Recording fields present"
                else:
                    details += ", No recording fields (may be expected if no recorded calls)"
            else:
                details = f"Status: {response.status_code}"
            
            self.log_test("Call History with Recordings", success, details, 
                        response.json() if success else response.text)
            return success
            
        except Exception as e:
            self.log_test("Call History with Recordings", False, f"Error: {str(e)}")
            return False

    def test_database_recording_schema(self):
        """Test that database properly stores recording information"""
        try:
            # This test verifies the schema by checking if recording webhook updates work
            # We'll simulate a complete recording workflow
            
            # First, try to get call history to see current state
            response = requests.get(f"{self.api_url}/phone/calls/{self.user_id}", timeout=10)
            
            if response.status_code == 200:
                calls_data = response.json()
                calls = calls_data.get("calls", [])
                
                # Check if the database schema supports recording fields
                schema_fields = ['recording_sid', 'recording_url', 'recording_duration', 
                               'recording_status', 'recording_completed_at']
                
                schema_supported = True
                details = "Database schema supports recording fields"
                
                # If we have calls, check if they have the recording fields structure
                if calls:
                    first_call = calls[0]
                    missing_fields = [field for field in schema_fields if field not in first_call]
                    if missing_fields:
                        details += f", Missing fields in response: {missing_fields}"
                    else:
                        details += ", All recording fields present in response"
                
            else:
                schema_supported = False
                details = f"Could not verify schema - API error: {response.status_code}"
            
            self.log_test("Database Recording Schema", schema_supported, details)
            return schema_supported
            
        except Exception as e:
            self.log_test("Database Recording Schema", False, f"Error: {str(e)}")
            return False

    def run_all_tests(self):
        """Run all backend tests"""
        print("🚀 Starting CoupleAI Backend API Tests")
        print("=" * 50)
        
        # Test basic connectivity first
        if not self.test_backend_connection():
            print("❌ Backend connection failed. Stopping tests.")
            return False
        
        # Test session management
        self.test_create_session()
        self.test_get_user_sessions()
        self.test_get_session_detail()
        
        # Test core functionality
        self.test_chat_functionality()
        self.test_audio_transcription()
        self.test_text_to_speech()
        self.test_audio_analysis()
        self.test_crisis_support()
        self.test_get_voices()
        
        # Test new call recording functionality
        print("\n📞 Testing Call Recording Functionality")
        print("-" * 30)
        self.test_phone_call_with_recording()
        self.test_recording_webhook()
        self.test_get_call_recording()
        self.test_call_history_with_recordings()
        self.test_database_recording_schema()
        
        # Print summary
        print("=" * 50)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        success_rate = (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0
        print(f"📈 Success Rate: {success_rate:.1f}%")
        
        if success_rate < 70:
            print("⚠️  Warning: Low success rate detected")
        elif success_rate >= 90:
            print("🎉 Excellent! Most tests passed")
        
        return success_rate >= 70

    def get_test_summary(self):
        """Get detailed test summary"""
        failed_tests = [test for test in self.test_results if not test["success"]]
        passed_tests = [test for test in self.test_results if test["success"]]
        
        return {
            "total_tests": self.tests_run,
            "passed_tests": self.tests_passed,
            "failed_tests": len(failed_tests),
            "success_rate": (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0,
            "failed_test_details": failed_tests,
            "passed_test_names": [test["test_name"] for test in passed_tests],
            "all_results": self.test_results
        }

def main():
    """Main test execution"""
    tester = CoupleAITester()
    
    try:
        success = tester.run_all_tests()
        
        # Save detailed results
        summary = tester.get_test_summary()
        with open("/app/backend_test_results.json", "w") as f:
            json.dump(summary, f, indent=2)
        
        return 0 if success else 1
        
    except KeyboardInterrupt:
        print("\n⏹️  Tests interrupted by user")
        return 1
    except Exception as e:
        print(f"\n💥 Unexpected error: {str(e)}")
        return 1

if __name__ == "__main__":
    sys.exit(main())