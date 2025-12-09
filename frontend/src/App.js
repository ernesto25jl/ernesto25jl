import React, { useState, useEffect, useRef } from 'react';
import '@/App.css';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import axios from 'axios';
import { ReactMediaRecorder } from 'react-media-recorder';
import { useDropzone } from 'react-dropzone';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { 
  Heart, 
  MessageCircle, 
  Mic, 
  MicOff, 
  Phone, 
  Upload, 
  Play, 
  Pause, 
  BarChart3, 
  Users, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Volume2,
  FileAudio,
  Brain,
  Shield,
  Lightbulb,
  User,
  Waves,
  Settings,
  Plus,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  History,
  ExternalLink,
  Copy
} from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Phone Assistant Dialog Component
const PhoneAssistantDialog = ({ isOpen, onClose, currentUser }) => {
  console.log('PhoneAssistantDialog render:', { isOpen, currentUser }); // Debug log
  const [activeView, setActiveView] = useState('dialer');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [message, setMessage] = useState('');
  const [selectedVoice, setSelectedVoice] = useState('21m00Tcm4TlVGMLaFGOy');
  const [availableVoices, setAvailableVoices] = useState([]);
  const [callHistory, setCallHistory] = useState([]);
  const [assistantConfig, setAssistantConfig] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  
  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState(null);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [aiVoiceOption, setAIVoiceOption] = useState(1); // 1=Minimal, 2=Standard, 3=Full
  const recordingTimerRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  
  // Draggable functionality - Start centered
  const [position, setPosition] = useState({ x: -1, y: -1 }); // -1 means center initially
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const dialogRef = useRef(null);

  // Position dialog firmly in bottom right corner
  useEffect(() => {
    if (isOpen && position.x === -1 && position.y === -1) {
      // Use smaller dimensions for mobile, larger for desktop
      const isMobile = window.innerWidth < 768;
      const dialogWidth = isMobile ? 180 : 350;  // Ultra compact 180px
      const dialogHeight = isMobile ? 400 : 500;  
      
      if (isMobile) {
        // Mobile: EXTREME bottom right - almost touching edges 
        const rightX = window.innerWidth - dialogWidth - 1;  // Only 1px from right edge
        const bottomY = window.innerHeight - dialogHeight - 1;  // Only 1px from bottom
        
        setPosition({
          x: Math.max(window.innerWidth - dialogWidth - 2, rightX),
          y: Math.max(window.innerHeight - dialogHeight - 2, bottomY)
        });
      } else {
        // Desktop: Keep more conservative positioning
        const rightX = window.innerWidth - dialogWidth - 15;
        const bottomY = window.innerHeight - dialogHeight - 15;
        
        setPosition({
          x: Math.max(window.innerWidth - dialogWidth - 20, rightX),
          y: Math.max(window.innerHeight - dialogHeight - 20, bottomY)
        });
      }
    }
  }, [isOpen, position]);

  useEffect(() => {
    if (isOpen) {
      fetchVoices();
      fetchCallHistory();
      fetchAssistantConfig();
    }
  }, [isOpen]);

  // Cleanup recording timer on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      if (recordedAudio) {
        URL.revokeObjectURL(recordedAudio);
      }
    };
  }, [recordedAudio]);

  const fetchVoices = async () => {
    try {
      const response = await axios.get(`${API}/voices`);
      setAvailableVoices(response.data.voices);
    } catch (error) {
      console.error('Error fetching voices:', error);
    }
  };

  const fetchCallHistory = async () => {
    try {
      const response = await axios.get(`${API}/phone/calls/${currentUser}`);
      setCallHistory(response.data.calls || []);
    } catch (error) {
      console.error('Error fetching call history:', error);
    }
  };

  const fetchAssistantConfig = async () => {
    try {
      const response = await axios.get(`${API}/phone/assistant/config/${currentUser}`);
      setAssistantConfig(response.data);
    } catch (error) {
      console.error('Error fetching assistant config:', error);
    }
  };

  const makePhoneCall = async () => {
    if (!phoneNumber.trim() || !message.trim()) {
      toast.error('Please enter phone number and message');
      return;
    }

    setIsLoading(true);
    try {
      const response = await axios.post(`${API}/phone/call/make`, {
        to_number: phoneNumber,
        message: message,
        voice_id: selectedVoice,
        personality: 'professional counselor'
      });

      toast.success(`Call initiated! Call ID: ${response.data.call_sid}`);
      setPhoneNumber('');
      setMessage('');
      fetchCallHistory(); // Refresh history
    } catch (error) {
      console.error('Error making phone call:', error);
      toast.error('Failed to make phone call. Please check your Twilio configuration.');
    } finally {
      setIsLoading(false);
    }
  };

  const configureAssistant = async () => {
    try {
      const config = {
        user_id: currentUser,
        voice_id: selectedVoice,
        personality: 'professional counselor',
        greeting_message: message || 'Hello! I\'m an AI counseling assistant. How can I help you today?',
        system_prompt: 'You are a professional relationship counselor AI assistant.',
        is_active: true
      };

      await axios.post(`${API}/phone/assistant/config`, config);
      toast.success('Voice assistant configured successfully!');
      fetchAssistantConfig();
    } catch (error) {
      console.error('Error configuring assistant:', error);
      toast.error('Failed to configure voice assistant');
    }
  };

  const clearCallHistory = async () => {
    try {
      await axios.delete(`${API}/phone/calls/clear`);
      setCallHistory([]);
      toast.success('Call history cleared successfully!');
    } catch (error) {
      console.error('Error clearing call history:', error);
      toast.error('Failed to clear call history');
    }
  };

  // Voice recording functions
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        const audioUrl = URL.createObjectURL(audioBlob);
        setRecordedAudio(audioUrl);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

      toast.success('Recording started');
    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Failed to start recording. Please check microphone permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      
      toast.success('Recording stopped');
    }
  };

  const saveVoiceRecording = async () => {
    if (!recordedAudio) {
      toast.error('No recording to save');
      return;
    }

    setIsProcessingVoice(true);
    try {
      // Convert audio URL to blob
      const response = await fetch(recordedAudio);
      const audioBlob = await response.blob();
      
      const formData = new FormData();
      formData.append('audio_file', audioBlob, 'voice_recording.wav');
      formData.append('voice_name', `${currentUser}_voice_${Date.now()}`);
      formData.append('description', 'User voice recording for AI cloning');
      formData.append('user_id', currentUser);

      const cloneResponse = await axios.post(`${API}/voices/clone`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      toast.success('Voice saved successfully! You can now use it for AI calls.');
      setRecordedAudio(null);
      setRecordingTime(0);
      fetchVoices(); // Refresh available voices
    } catch (error) {
      console.error('Error saving voice recording:', error);
      toast.error('Failed to save voice recording');
    } finally {
      setIsProcessingVoice(false);
    }
  };

  const discardRecording = () => {
    if (recordedAudio) {
      URL.revokeObjectURL(recordedAudio);
    }
    setRecordedAudio(null);
    setRecordingTime(0);
    toast.success('Recording discarded');
  };

  // Voice recording functions
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        const audioUrl = URL.createObjectURL(audioBlob);
        setRecordedAudio(audioUrl);
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      
      // Start timer
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
      
      toast.success('🎙️ Recording started!');
    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('❌ Could not access microphone');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      // Clear timer
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      
      toast.success('🎤 Recording stopped!');
    }
  };

  const saveVoiceRecording = async () => {
    if (!recordedAudio) {
      toast.error('❌ No recording to save');
      return;
    }

    setIsProcessingVoice(true);
    
    try {
      // Convert audio URL to blob
      const response = await fetch(recordedAudio);
      const blob = await response.blob();
      
      // Create form data
      const formData = new FormData();
      formData.append('audio_file', blob, 'recording.wav');
      formData.append('voice_name', `Custom Voice ${Date.now()}`);
      formData.append('description', 'User recorded voice for AI calls');
      formData.append('user_id', currentUser);

      // Send to voice cloning endpoint
      const cloneResponse = await axios.post(`${API}/voices/clone`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      toast.success('✨ Voice saved as AI speaker!');
      
      // Refresh available voices
      await fetchAvailableVoices();
      
      // Clear recording
      setRecordedAudio(null);
      setRecordingTime(0);
      
    } catch (error) {
      console.error('Error saving voice:', error);
      toast.error('❌ Failed to save voice recording');
    } finally {
      setIsProcessingVoice(false);
    }
  };

  const discardRecording = () => {
    if (recordedAudio) {
      URL.revokeObjectURL(recordedAudio);
      setRecordedAudio(null);
    }
    setRecordingTime(0);
    toast.success('🗑️ Recording discarded');
  };

  const addDigit = (digit) => {
    setPhoneNumber(prev => prev + digit);
  };

  const deleteDigit = () => {
    setPhoneNumber(prev => prev.slice(0, -1));
  };

  const clearNumber = () => {
    setPhoneNumber('');
  };

  const formatPhoneNumber = (number) => {
    const cleaned = number.replace(/\D/g, '');
    if (cleaned.length >= 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6, 10)}`;
    }
    return cleaned;
  };

  // Draggable handlers
  const handleMouseDown = (e) => {
    setIsDragging(true);
    setDragStart({
      x: e.clientX - position.x,
      y: e.clientY - position.y
    });
    e.preventDefault();
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    
    const newX = e.clientX - dragStart.x;
    const newY = e.clientY - dragStart.y;
    
    // Keep dialog within viewport bounds
    const maxX = window.innerWidth - (dialogRef.current?.offsetWidth || 800);
    const maxY = window.innerHeight - (dialogRef.current?.offsetHeight || 600);
    
    setPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY))
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e) => {
    const touch = e.touches[0];
    setIsDragging(true);
    setDragStart({
      x: touch.clientX - position.x,
      y: touch.clientY - position.y
    });
    e.preventDefault();
  };

  const handleTouchMove = (e) => {
    if (!isDragging) return;
    
    const touch = e.touches[0];
    const newX = touch.clientX - dragStart.x;
    const newY = touch.clientY - dragStart.y;
    
    // Keep dialog within viewport bounds
    const maxX = window.innerWidth - (dialogRef.current?.offsetWidth || 800);
    const maxY = window.innerHeight - (dialogRef.current?.offsetHeight || 600);
    
    setPosition({
      x: Math.max(0, Math.min(newX, maxX)),
      y: Math.max(0, Math.min(newY, maxY))
    });
    e.preventDefault();
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  // Add event listeners for drag functionality
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.removeEventListener('touchmove', handleTouchMove);
        document.removeEventListener('touchend', handleTouchEnd);
      };
    }
  }, [isDragging, dragStart, position]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        ref={dialogRef}
        className="mobile-dialog-content bg-gradient-to-br from-slate-50 to-blue-50"
        style={{
          position: 'fixed',
          left: `${position.x}px`,
          top: `${position.y}px`,
          transform: 'none',
          margin: 0,
          cursor: isDragging ? 'grabbing' : 'grab'
        }}
      >
        {/* Stylish Glass Header - Compact */}
        <div 
          className="glass-header flex items-center justify-between p-2 rounded-t-3xl cursor-move select-none"
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
        >
          <div className="flex items-center gap-2 pointer-events-none">
            <div className="bg-gradient-to-br from-green-400 to-emerald-500 p-1.5 rounded-full shadow-lg floating">
              <PhoneCall className="w-3 h-3 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900">AI Phone</h2>
              <p className="text-xs text-gray-500">📱 Drag to move</p>
            </div>
          </div>
          <Button 
            onClick={onClose}
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 rounded-full hover:bg-white/50 pointer-events-auto transition-all duration-200"
          >
            <Plus className="w-3 h-3 rotate-45 text-gray-600" />
          </Button>
        </div>

        {/* Stylish Navigation Pills - Compact */}
        <div className="flex gap-1 p-2 bg-transparent">
          <Button
            onClick={() => setActiveView('dialer')}
            size="sm"
            className={`flex-1 h-7 text-xs nav-pill ${activeView === 'dialer' ? 'nav-pill active text-white' : 'text-gray-700'}`}
          >
            <PhoneCall className="w-2.5 h-2.5 mr-1" />
            Dial
          </Button>
          <Button
            onClick={() => setActiveView('voice')}
            size="sm"
            className={`flex-1 h-7 text-xs nav-pill ${activeView === 'voice' ? 'nav-pill active text-white' : 'text-gray-700'}`}
          >
            <User className="w-2.5 h-2.5 mr-1" />
            Voice
          </Button>
          <Button
            onClick={() => setActiveView('history')}
            size="sm"
            className={`flex-1 h-7 text-xs nav-pill ${activeView === 'history' ? 'nav-pill active text-white' : 'text-gray-700'}`}
          >
            <History className="w-2.5 h-2.5 mr-1" />
            Log
          </Button>
        </div>

          {activeView === 'dialer' && (
            <div className="p-2 space-y-2 pb-6 overflow-y-auto max-h-[60vh]">
              {/* Phone Number Display - Clean, No Blocking Text */}
              <div className="bg-gradient-to-r from-green-50/80 to-emerald-50/80 rounded-lg border border-white/30 shadow-lg backdrop-blur-sm">
                <div className="p-1.5">
                  <div className="text-center">
                    {/* Phone Number label removed for cleaner UI */}
                    <div className="bg-gradient-to-r from-white/80 to-green-50/80 rounded-md p-1.5 min-h-[28px] flex items-center justify-center border border-green-200/50">
                      <span className="text-sm font-mono font-bold text-pink-600 md:text-lg" style={{textShadow: '1px 1px 2px rgba(0,0,0,0.3)'}}>
                        {phoneNumber ? formatPhoneNumber(phoneNumber) : 'Enter number...'}
                      </span>
                    </div>
                  </div>
                  
                  {/* Quick Actions - Compact */}
                  <div className="flex gap-1 justify-center mt-1">
                    <Button 
                      onClick={deleteDigit}
                      variant="outline" 
                      size="sm"
                      disabled={!phoneNumber}
                      className="h-6 px-1.5 text-xs bg-white/70 hover:bg-white/90 border-green-300/50 text-pink-600 font-semibold"
                      style={{textShadow: '1px 1px 2px rgba(0,0,0,0.2)'}}
                    >
                      <span className="text-xs">⌫</span>
                    </Button>
                    <Button 
                      onClick={clearNumber}
                      variant="outline" 
                      size="sm"
                      disabled={!phoneNumber}
                      className="h-6 px-1.5 text-xs bg-white/70 hover:bg-white/90 border-green-300/50 text-pink-600 font-semibold"
                      style={{textShadow: '1px 1px 2px rgba(0,0,0,0.2)'}}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              </div>

              {/* Stylish Number Pad - 80% Bigger Numbers, Proportional */}
              <div className="stylish-card rounded-lg p-1 bg-gradient-to-br from-green-100/80 to-emerald-100/80 border border-white/20 shadow-xl backdrop-blur-sm">
                <div className="grid grid-cols-3 gap-1 w-full max-w-[140px] mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((digit, index) => {
                    // Numbers 1-9 get 80% bigger size, *, 0, # stay smaller
                    const isBigNumber = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(digit);
                    const buttonHeight = isBigNumber ? 'h-[72px]' : 'h-[50px]'; // 80% bigger for 1-9
                    const fontSize = isBigNumber ? 'text-2xl' : 'text-lg';
                    
                    return (
                      <Button
                        key={digit}
                        onClick={() => addDigit(digit)}
                        className={`${buttonHeight} w-full min-w-[35px] ${fontSize} font-bold number-pad-button border-0 text-pink-600 bg-white/80 hover:bg-white/90 shadow-sm hover:shadow-md transition-all duration-200 flex items-center justify-center md:h-10 md:text-base md:min-w-[40px]`}
                        style={{
                          textShadow: '1px 1px 2px rgba(0,0,0,0.3)'
                        }}
                      >
                        {digit}
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Call Button - Prominent */}
              <div className="flex justify-center pt-2">
                <Button
                  onClick={makePhoneCall}
                  disabled={!phoneNumber || isLoading}
                  className="h-12 px-6 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-bold text-sm rounded-xl shadow-lg"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                      Calling...
                    </>
                  ) : (
                    <>
                      <Phone className="w-4 h-4 mr-2" />
                      Make Call
                    </>
                  )}
                </Button>
              </div>

              {/* Voice & Message Settings - Compact */}
              <Card className="bg-white shadow-sm">
                <CardContent className="p-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">AI Voice</label>
                    <select 
                      value={selectedVoice}
                      onChange={(e) => setSelectedVoice(e.target.value)}
                      className="w-full px-3 py-2 h-9 text-sm border rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    >
                      {availableVoices.map(voice => (
                        <option key={voice.voice_id} value={voice.voice_id}>
                          {voice.name} {voice.type === 'cloned' ? '(Your Voice)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Message Script</label>
                    <Textarea
                      placeholder="Hi! I'm calling on behalf of our relationship counseling service..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      rows={2}
                      className="w-full text-sm p-2 border rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Spacer to push call button to bottom */}
              <div className="flex-1"></div>
            </div>
          )}

          {activeView === 'voice' && (
            <div className="p-2 space-y-3 pb-20 overflow-y-auto max-h-[60vh]">
              
              {/* FUTURISTIC VOICE RECORDING - PINK NEON THEME */}
              <div className="relative bg-gradient-to-br from-pink-900/20 via-fuchsia-800/30 to-purple-900/20 rounded-2xl border-2 border-pink-400/30 shadow-2xl backdrop-blur-md overflow-hidden">
                {/* Animated Background Pattern */}
                <div className="absolute inset-0 bg-gradient-to-r from-pink-500/5 via-transparent to-fuchsia-500/5 animate-pulse"></div>
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(236,72,153,0.1),transparent_70%)]"></div>
                
                <div className="relative p-4">
                  <div className="text-center mb-4">
                    {/* Futuristic Icon with Glow */}
                    <div className="relative mx-auto mb-3 w-14 h-14">
                      <div className="absolute inset-0 bg-gradient-to-r from-pink-500 to-fuchsia-500 rounded-full animate-pulse blur-lg opacity-60"></div>
                      <div className="relative bg-gradient-to-r from-pink-600 to-fuchsia-600 rounded-full p-3 shadow-lg border border-pink-300/50">
                        <Mic className="w-8 h-8 text-white drop-shadow-lg" />
                      </div>
                    </div>
                    
                    <h3 className="text-lg font-bold bg-gradient-to-r from-pink-400 to-fuchsia-300 bg-clip-text text-transparent mb-2" 
                        style={{textShadow: '0 0 20px rgba(236,72,153,0.5)', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))'}}>
                      Neural Voice Capture
                    </h3>
                    <p className="text-sm text-pink-200" style={{textShadow: '0 1px 2px rgba(0,0,0,0.5)'}}>
                      Create quantum AI speaker consciousness
                    </p>
                  </div>

                  {/* Futuristic Recording Controls */}
                  <div className="space-y-4">
                    {/* Main Record Button with Holographic Effect */}
                    <div className="flex justify-center">
                      <div className="relative">
                        <div className={`absolute inset-0 rounded-2xl ${isRecording ? 'bg-red-500/50 animate-ping' : 'bg-pink-500/30'} blur-xl`}></div>
                        <Button
                          onClick={isRecording ? stopRecording : startRecording}
                          className={`relative h-16 px-8 font-bold text-lg rounded-2xl transition-all duration-300 transform hover:scale-105 shadow-2xl border-2 ${
                            isRecording 
                              ? 'bg-gradient-to-r from-red-600 to-pink-600 border-red-400/50 text-white animate-pulse' 
                              : 'bg-gradient-to-r from-pink-600 to-fuchsia-600 border-pink-400/50 text-white hover:from-pink-500 hover:to-fuchsia-500'
                          }`}
                          disabled={isProcessingVoice}
                          style={{
                            boxShadow: isRecording 
                              ? '0 0 30px rgba(239,68,68,0.6), inset 0 1px 0 rgba(255,255,255,0.2)'
                              : '0 0 30px rgba(236,72,153,0.6), inset 0 1px 0 rgba(255,255,255,0.2)'
                          }}
                        >
                          <div className="flex items-center gap-3">
                            {isRecording ? (
                              <>
                                <div className="w-6 h-6 bg-red-500 rounded-full animate-pulse"></div>
                                <span>STOP REC</span>
                              </>
                            ) : (
                              <>
                                <Mic className="w-6 h-6" />
                                <span>START REC</span>
                              </>
                            )}
                          </div>
                        </Button>
                      </div>
                    </div>

                    {/* Recording Timer with Neon Effect */}
                    {recordingTime > 0 && (
                      <div className="text-center">
                        <div className="inline-block bg-black/50 backdrop-blur-sm rounded-xl px-4 py-2 border border-pink-400/30">
                          <span className="text-2xl font-mono bg-gradient-to-r from-pink-400 to-fuchsia-300 bg-clip-text text-transparent font-bold"
                                style={{filter: 'drop-shadow(0 0 10px rgba(236,72,153,0.8))'}}>
                            {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Audio Playback with Futuristic Controls */}
                    {recordedAudio && (
                      <div className="space-y-3">
                        <div className="bg-black/40 backdrop-blur-sm rounded-xl p-3 border border-pink-400/30">
                          <audio 
                            controls 
                            src={recordedAudio} 
                            className="w-full h-10 opacity-80 filter brightness-110"
                          />
                        </div>
                        
                        <div className="flex gap-2 justify-center">
                          <Button
                            onClick={saveVoiceRecording}
                            disabled={isProcessingVoice}
                            className="h-10 px-6 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-semibold rounded-xl shadow-lg border border-emerald-400/50"
                            style={{boxShadow: '0 0 20px rgba(16,185,129,0.4)'}}
                          >
                            {isProcessingVoice ? (
                              <>
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                                Processing...
                              </>
                            ) : (
                              <>
                                ✨ Save AI Voice
                              </>
                            )}
                          </Button>
                          <Button
                            onClick={discardRecording}
                            className="h-10 px-4 bg-gradient-to-r from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-white font-semibold rounded-xl shadow-lg border border-gray-600/50"
                          >
                            🗑️ Discard
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* FUTURISTIC AI VOICE OPTIONS - PINK CYBERPUNK THEME */}
              <div className="space-y-3">
                <div className="text-center mb-3">
                  <h4 className="text-lg font-bold bg-gradient-to-r from-pink-400 via-fuchsia-300 to-violet-400 bg-clip-text text-transparent" 
                      style={{filter: 'drop-shadow(0 2px 8px rgba(236,72,153,0.6))'}}>
                    🚀 Neural Interface Modes
                  </h4>
                  <p className="text-xs text-pink-200/80">Choose your AI consciousness level</p>
                </div>
                
                {/* Option 1: QUANTUM MINIMAL */}
                <div className={`relative group cursor-pointer transition-all duration-300 transform hover:scale-105 ${aiVoiceOption === 1 ? 'ring-2 ring-pink-400 shadow-2xl' : ''}`}
                     onClick={() => setAIVoiceOption(1)}>
                  <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-cyan-500/20 rounded-xl blur-sm group-hover:blur-none transition-all duration-300"></div>
                  <div className="relative bg-gradient-to-br from-blue-900/40 via-indigo-800/40 to-cyan-900/40 rounded-xl border border-cyan-400/30 p-3 backdrop-blur-md">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 bg-cyan-400 rounded-full animate-pulse shadow-lg" style={{boxShadow: '0 0 10px rgba(34,211,238,0.8)'}}></div>
                        <span className="text-sm font-bold bg-gradient-to-r from-cyan-300 to-blue-300 bg-clip-text text-transparent">
                          QUANTUM • MINIMAL
                        </span>
                      </div>
                      <div className={`w-6 h-6 rounded-full border-2 ${aiVoiceOption === 1 ? 'bg-pink-500 border-pink-400' : 'border-cyan-400/50'} flex items-center justify-center`}>
                        {aiVoiceOption === 1 && <div className="w-2 h-2 bg-white rounded-full"></div>}
                      </div>
                    </div>
                    <select 
                      value={selectedVoice}
                      onChange={(e) => setSelectedVoice(e.target.value)}
                      className="w-full px-3 py-2 h-8 text-xs bg-black/50 text-cyan-200 border border-cyan-400/30 rounded-lg backdrop-blur-sm"
                      disabled={aiVoiceOption !== 1}
                    >
                      {availableVoices.map(voice => (
                        <option key={voice.voice_id} value={voice.voice_id} className="bg-gray-900 text-cyan-200">
                          {voice.name} {voice.type === 'cloned' ? '(Neural Clone)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Option 2: NEURAL STANDARD */}
                <div className={`relative group cursor-pointer transition-all duration-300 transform hover:scale-105 ${aiVoiceOption === 2 ? 'ring-2 ring-pink-400 shadow-2xl' : ''}`}
                     onClick={() => setAIVoiceOption(2)}>
                  <div className="absolute inset-0 bg-gradient-to-r from-purple-600/20 to-violet-500/20 rounded-xl blur-sm group-hover:blur-none transition-all duration-300"></div>
                  <div className="relative bg-gradient-to-br from-purple-900/40 via-fuchsia-800/40 to-violet-900/40 rounded-xl border border-violet-400/30 p-3 backdrop-blur-md">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 bg-violet-400 rounded-full animate-pulse shadow-lg" style={{boxShadow: '0 0 10px rgba(139,92,246,0.8)'}}></div>
                        <span className="text-sm font-bold bg-gradient-to-r from-violet-300 to-purple-300 bg-clip-text text-transparent">
                          NEURAL • STANDARD
                        </span>
                      </div>
                      <div className={`w-6 h-6 rounded-full border-2 ${aiVoiceOption === 2 ? 'bg-pink-500 border-pink-400' : 'border-violet-400/50'} flex items-center justify-center`}>
                        {aiVoiceOption === 2 && <div className="w-2 h-2 bg-white rounded-full"></div>}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <select 
                        value={selectedVoice}
                        onChange={(e) => setSelectedVoice(e.target.value)}
                        className="w-full px-3 py-2 h-8 text-xs bg-black/50 text-violet-200 border border-violet-400/30 rounded-lg backdrop-blur-sm"
                        disabled={aiVoiceOption !== 2}
                      >
                        {availableVoices.map(voice => (
                          <option key={voice.voice_id} value={voice.voice_id} className="bg-gray-900 text-violet-200">
                            {voice.name} {voice.type === 'cloned' ? '(Neural Clone)' : ''}
                          </option>
                        ))}
                      </select>
                      <textarea 
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-black/50 text-violet-200 border border-violet-400/30 rounded-lg resize-none backdrop-blur-sm"
                        rows={2} 
                        placeholder="Neural message protocol..."
                        disabled={aiVoiceOption !== 2}
                      />
                    </div>
                  </div>
                </div>

                {/* Option 3: CYBERPUNK FULL */}
                <div className={`relative group cursor-pointer transition-all duration-300 transform hover:scale-105 ${aiVoiceOption === 3 ? 'ring-2 ring-pink-400 shadow-2xl' : ''}`}
                     onClick={() => setAIVoiceOption(3)}>
                  <div className="absolute inset-0 bg-gradient-to-r from-pink-600/20 to-fuchsia-500/20 rounded-xl blur-sm group-hover:blur-none transition-all duration-300"></div>
                  <div className="relative bg-gradient-to-br from-pink-900/40 via-fuchsia-800/40 to-rose-900/40 rounded-xl border border-pink-400/30 p-3 backdrop-blur-md">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 bg-pink-400 rounded-full animate-pulse shadow-lg" style={{boxShadow: '0 0 10px rgba(236,72,153,0.8)'}}></div>
                        <span className="text-sm font-bold bg-gradient-to-r from-pink-300 to-fuchsia-300 bg-clip-text text-transparent">
                          CYBERPUNK • FULL
                        </span>
                      </div>
                      <div className={`w-6 h-6 rounded-full border-2 ${aiVoiceOption === 3 ? 'bg-pink-500 border-pink-400' : 'border-pink-400/50'} flex items-center justify-center`}>
                        {aiVoiceOption === 3 && <div className="w-2 h-2 bg-white rounded-full"></div>}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <select 
                        value={selectedVoice}
                        onChange={(e) => setSelectedVoice(e.target.value)}
                        className="w-full px-3 py-2 h-8 text-xs bg-black/50 text-pink-200 border border-pink-400/30 rounded-lg backdrop-blur-sm"
                        disabled={aiVoiceOption !== 3}
                      >
                        {availableVoices.map(voice => (
                          <option key={voice.voice_id} value={voice.voice_id} className="bg-gray-900 text-pink-200">
                            {voice.name} {voice.type === 'cloned' ? '(Neural Clone)' : ''}
                          </option>
                        ))}
                      </select>
                      <textarea 
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-black/50 text-pink-200 border border-pink-400/30 rounded-lg resize-none backdrop-blur-sm"
                        rows={2} 
                        placeholder="Cyberpunk consciousness matrix..."
                        disabled={aiVoiceOption !== 3}
                      />
                      <div className="flex gap-2">
                        <Button
                          onClick={configureAssistant}
                          className="h-8 px-4 text-xs bg-gradient-to-r from-pink-600 to-fuchsia-600 hover:from-pink-500 hover:to-fuchsia-500 text-white font-semibold rounded-lg shadow-lg border border-pink-400/50"
                          disabled={aiVoiceOption !== 3}
                          style={{boxShadow: '0 0 15px rgba(236,72,153,0.4)'}}
                        >
                          ⚡ Deploy Neural
                        </Button>
                        <Button
                          className="h-8 px-4 text-xs bg-gradient-to-r from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-white font-semibold rounded-lg shadow-lg border border-gray-600/50"
                          disabled={aiVoiceOption !== 3}
                        >
                          🧪 Test Matrix
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeView === 'history' && (
            <div className="p-4 space-y-6 pb-48 md:pb-40">
              <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 shadow-lg">
                <CardContent className="p-6">
                    <div className="flex items-center justify-between mb-6">
                      <div className="text-center flex-1">
                        <div className="bg-gradient-to-r from-blue-500 to-indigo-600 p-3 rounded-full w-fit mx-auto mb-4">
                          <History className="w-6 h-6 text-white" />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 mb-2">Call History</h3>
                        <p className="text-gray-600">Review your recent phone calls</p>
                      </div>
                      {callHistory.length > 0 && (
                        <Button 
                          onClick={clearCallHistory}
                          variant="outline"
                          size="sm"
                          className="h-8 px-3 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          Clear All
                        </Button>
                      )}
                    </div>
                  
                  {callHistory.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <Phone className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                      <p>No phone calls yet</p>
                      <p className="text-sm mt-2">Your call history will appear here</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {callHistory.map((call, index) => (
                        <div key={index} className="bg-white/80 border border-blue-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              {call.direction === 'inbound' ? (
                                <PhoneIncoming className="w-4 h-4 text-blue-500" />
                              ) : (
                                <PhoneOutgoing className="w-4 h-4 text-green-500" />
                              )}
                              <span className="font-medium">
                                {call.direction === 'inbound' ? call.from_number : call.to_number}
                              </span>
                            </div>
                            <Badge variant={call.status === 'completed' ? 'default' : 'secondary'}>
                              {call.status}
                            </Badge>
                          </div>
                          
                          {call.message && (
                            <p className="text-sm text-gray-600 mb-2 bg-gray-50 p-2 rounded">{call.message}</p>
                          )}
                          
                          <div className="flex justify-between items-center text-xs text-gray-500">
                            <span>{new Date(call.created_at).toLocaleString()}</span>
                            <div className="flex items-center gap-2">
                              {call.duration && <span>{call.duration}s</span>}
                              {call.recording_url && (
                                <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                                  🎙️ Recorded
                                </Badge>
                              )}
                            </div>
                          </div>
                          
                          {/* Recording Controls */}
                          {call.recording_url && (
                            <div className="mt-2 pt-2 border-t border-gray-200">
                              <div className="flex items-center justify-between">
                                <span className="text-xs text-gray-600">
                                  Recording ({call.recording_duration}s)
                                </span>
                                <div className="flex gap-1">
                                  <Button 
                                    size="sm" 
                                    variant="outline"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => window.open(call.recording_url, '_blank')}
                                  >
                                    <ExternalLink className="w-3 h-3 mr-1" />
                                    Play
                                  </Button>
                                  <Button 
                                    size="sm" 
                                    variant="outline"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => navigator.clipboard.writeText(call.recording_url)}
                                  >
                                    <Copy className="w-3 h-3 mr-1" />
                                    Copy URL
                                  </Button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
      </DialogContent>
    </Dialog>
  );
};

// Main Dashboard Component
const Dashboard = ({ currentUser, onSessionSelect }) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showPhoneDialog, setShowPhoneDialog] = useState(false);

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const response = await axios.get(`${API}/sessions/${currentUser}`);
      setSessions(response.data);
    } catch (error) {
      console.error('Error fetching sessions:', error);
      toast.error('Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  const createSession = async (type, title) => {
    try {
      const response = await axios.post(`${API}/sessions`, {
        user_id: currentUser,
        session_type: type,
        title
      });
      setSessions([response.data, ...sessions]);
      toast.success('Session created successfully');
      onSessionSelect(response.data);
    } catch (error) {
      console.error('Error creating session:', error);
      toast.error('Failed to create session');
    }
  };

  const clearAllSessions = async () => {
    try {
      await axios.delete(`${API}/sessions/clear`);
      setSessions([]);
      toast.success('All sessions cleared successfully!');
    } catch (error) {
      console.error('Error clearing sessions:', error);
      toast.error('Failed to clear sessions');
    }
  };

  const SessionCard = ({ session }) => {
    const getTypeColor = (type) => {
      switch (type) {
        case 'crisis_support': return 'bg-red-500';
        case 'argument_analysis': return 'bg-orange-500';
        default: return 'bg-blue-500';
      }
    };

    const getTypeIcon = (type) => {
      switch (type) {
        case 'crisis_support': return <Shield className="w-4 h-4" />;
        case 'argument_analysis': return <BarChart3 className="w-4 h-4" />;
        default: return <MessageCircle className="w-4 h-4" />;
      }
    };

    return (
      <Card 
        className="cursor-pointer hover:shadow-lg transition-all duration-200 border-l-4 bg-white/95 backdrop-blur-sm"
        style={{ borderLeftColor: getTypeColor(session.session_type).replace('bg-', '#') }}
        onClick={() => onSessionSelect(session)}
        data-testid={`session-card-${session.id}`}
      >
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getTypeIcon(session.session_type)}
              <CardTitle className="text-lg">{session.title}</CardTitle>
            </div>
            <Badge variant="secondary" className="text-xs">
              {session.session_type.replace('_', ' ')}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>Messages: {session.messages?.length || 0}</span>
          </div>
          {session.analysis_results && (
            <div className="mt-3">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-purple-600" />
                <span className="text-sm font-medium">Analysis Complete</span>
              </div>
              {session.analysis_results.health_score && (
                <Progress value={session.analysis_results.health_score * 10} className="mt-2" />
              )}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-rose-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading your sessions...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative">
      {/* Background overlay for better readability */}
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50/95 via-slate-50/50 to-orange-50/50"></div>
      <div className="container mx-auto px-6 py-8 relative z-10">
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="bg-gradient-to-r from-blue-500 to-indigo-600 p-3 rounded-2xl">
              <Heart className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              CoupleAI
            </h1>
          </div>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Your AI-powered relationship counseling companion. Get personalized guidance, analyze conversations, and build stronger connections.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-12">
          <Card 
            className="cursor-pointer hover:shadow-xl transition-all duration-300 border-0 bg-gradient-to-br from-blue-50/95 to-indigo-50/95 backdrop-blur-sm"
            onClick={() => createSession('general_counseling', 'Counseling Session')}
            data-testid="create-counseling-session"
          >
            <CardContent className="p-8 text-center">
              <div className="bg-gradient-to-r from-blue-500 to-indigo-600 p-4 rounded-2xl w-fit mx-auto mb-4">
                <MessageCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Start Counseling</h3>
              <p className="text-gray-600">Begin a guided conversation with our AI counselor</p>
            </CardContent>
          </Card>

          <Card 
            className="cursor-pointer hover:shadow-xl transition-all duration-300 border-0 bg-gradient-to-br from-orange-50/95 to-red-50/95 backdrop-blur-sm"
            onClick={() => createSession('argument_analysis', 'Argument Analysis')}
            data-testid="create-argument-analysis"
          >
            <CardContent className="p-8 text-center">
              <div className="bg-gradient-to-r from-orange-500 to-red-600 p-4 rounded-2xl w-fit mx-auto mb-4">
                <BarChart3 className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Analyze Conversation</h3>
              <p className="text-gray-600">Upload or record a conversation for AI analysis</p>
            </CardContent>
          </Card>

          <Card 
            className="cursor-pointer hover:shadow-xl transition-all duration-300 border-0 bg-gradient-to-br from-red-50/95 to-orange-50/95 backdrop-blur-sm"
            onClick={() => createSession('crisis_support', 'Crisis Support')}
            data-testid="create-crisis-support"
          >
            <CardContent className="p-8 text-center">
              <div className="bg-gradient-to-r from-red-500 to-rose-600 p-4 rounded-2xl w-fit mx-auto mb-4">
                <Shield className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Crisis Support</h3>
              <p className="text-gray-600">Get immediate help during relationship crises</p>
            </CardContent>
          </Card>

          <Card 
            className="cursor-pointer hover:shadow-xl transition-all duration-300 border-0 bg-gradient-to-br from-green-50/95 to-emerald-50/95 backdrop-blur-sm"
            onClick={() => {
              console.log('Phone Assistant clicked'); // Debug log
              setShowPhoneDialog(true);
            }}
            data-testid="phone-assistant"
          >
            <CardContent className="p-8 text-center">
              <div className="bg-gradient-to-r from-green-500 to-emerald-600 p-4 rounded-2xl w-fit mx-auto mb-4">
                <PhoneCall className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Phone Assistant</h3>
              <p className="text-gray-600">AI calls on your behalf with cloned voice</p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Sessions */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-900">Recent Sessions</h2>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="px-3 py-1">
                {sessions.length} total sessions
              </Badge>
              {sessions.length > 0 && (
                <Button 
                  onClick={clearAllSessions}
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  Clear All Sessions
                </Button>
              )}
            </div>
          </div>
          
          {sessions.length === 0 ? (
            <Card className="text-center py-12 bg-white/95 backdrop-blur-sm">
              <CardContent>
                <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">No sessions yet</h3>
                <p className="text-gray-600 mb-6">Start your first session to begin your relationship journey</p>
                <Button 
                  onClick={() => createSession('general_counseling', 'My First Session')}
                  className="bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700"
                  data-testid="first-session-btn"
                >
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Start Your First Session
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
              {sessions.map((session, index) => (
                <SessionCard key={session.id || `session-${index}`} session={session} />
              ))}
            </div>
          )}
        </div>

        {/* Phone Assistant Dialog */}
        <PhoneAssistantDialog 
          isOpen={showPhoneDialog}
          onClose={() => setShowPhoneDialog(false)}
          currentUser={currentUser}
        />
      </div>
    </div>
  );
};

// Session Detail Component
const SessionDetail = ({ session, onBack }) => {
  const [messages, setMessages] = useState(session.messages || []);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [analysis, setAnalysis] = useState(session.analysis_results);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState('21m00Tcm4TlVGMLaFGOy'); // Default Dr. Sarah
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [currentAudio, setCurrentAudio] = useState(null);
  const [clonedVoices, setClonedVoices] = useState([]);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
    fetchVoices();
    fetchClonedVoices();
  }, [messages]);

  const fetchVoices = async () => {
    try {
      const response = await axios.get(`${API}/voices`);
      setAvailableVoices(response.data.voices);
    } catch (error) {
      console.error('Error fetching voices:', error);
    }
  };

  const fetchClonedVoices = async () => {
    try {
      const response = await axios.get(`${API}/voices/cloned/${session.user_id || 'user_001'}`);
      setClonedVoices(response.data.cloned_voices);
    } catch (error) {
      console.error('Error fetching cloned voices:', error);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim()) return;

    setIsLoading(true);
    try {
      if (isVoiceMode) {
        // Send voice conversation request
        const response = await axios.post(`${API}/conversation/voice`, {
          session_id: session.id,
          voice_id: selectedVoice,
          text_message: newMessage,
          response_voice_id: selectedVoice
        });
        
        setMessages(prev => [...prev, 
          { user: newMessage, timestamp: new Date().toISOString() },
          { 
            ai: response.data.text_response, 
            timestamp: new Date().toISOString(),
            audioUrl: response.data.audio_url,
            voiceId: response.data.voice_id
          }
        ]);

        // Auto-play the voice response
        if (response.data.audio_url && response.data.audio_url !== "data:audio/mpeg;base64,placeholder") {
          const audio = new Audio(response.data.audio_url);
          setCurrentAudio(audio);
          audio.play().catch(e => console.log('Audio play failed:', e));
        }
        
        toast.success('Voice message sent');
      } else {
        // Regular text chat
        const response = await axios.post(`${API}/chat`, {
          session_id: session.id,
          message: newMessage,
          sender: 'user'
        });
        
        setMessages(prev => [...prev, 
          { user: newMessage, timestamp: new Date().toISOString() },
          { ai: response.data.message, timestamp: response.data.timestamp }
        ]);
        
        toast.success('Message sent');
      }
      
      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const AudioRecorder = () => {
    const { getRootProps, getInputProps, isDragActive } = useDropzone({
      accept: {
        'audio/*': ['.mp3', '.wav', '.m4a', '.ogg']
      },
      onDrop: handleAudioUpload
    });

    async function handleAudioUpload(files) {
      const file = files[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('audio_file', file);

      try {
        const response = await axios.post(`${API}/stt/transcribe`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        
        setNewMessage(response.data.transcribed_text);
        toast.success('Audio transcribed successfully');
      } catch (error) {
        console.error('Error transcribing audio:', error);
        toast.error('Failed to transcribe audio');
      }
    }

    return (
      <div className="space-y-4">
        <ReactMediaRecorder
          audio
          render={({ status, startRecording, stopRecording, mediaBlobUrl }) => (
            <div className="flex items-center gap-2">
              <Button
                onClick={isRecording ? stopRecording : startRecording}
                variant={isRecording ? "destructive" : "outline"}
                size="sm"
                className={isRecording ? "animate-pulse" : ""}
                data-testid="record-audio-btn"
              >
                {isRecording ? <MicOff className="w-4 h-4 mr-2" /> : <Mic className="w-4 h-4 mr-2" />}
                {isRecording ? 'Stop Recording' : 'Start Recording'}
              </Button>
              
              {mediaBlobUrl && (
                <Button size="sm" variant="outline" data-testid="play-recording-btn">
                  <Play className="w-4 h-4 mr-2" />
                  <audio src={mediaBlobUrl} controls className="max-w-xs" />
                </Button>
              )}
            </div>
          )}
        />
        
        <div 
          {...getRootProps()} 
          className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${
            isDragActive ? 'border-rose-400 bg-rose-50' : 'border-gray-300 hover:border-rose-400'
          }`}
          data-testid="audio-upload-zone"
        >
          <input {...getInputProps()} />
          <FileAudio className="w-8 h-8 mx-auto mb-2 text-gray-400" />
          <p className="text-sm text-gray-600">
            {isDragActive ? 'Drop audio file here...' : 'Drag & drop audio files, or click to select'}
          </p>
          <p className="text-xs text-gray-500 mt-1">Supports MP3, WAV, M4A, OGG</p>
        </div>
      </div>
    );
  };

  const VoiceCloning = () => {
    const [isCloning, setIsCloning] = useState(false);
    const [voiceName, setVoiceName] = useState('');
    const [cloneFiles, setCloneFiles] = useState([]);

    const { getRootProps: getCloneRootProps, getInputProps: getCloneInputProps, isDragActive: isCloneDragActive } = useDropzone({
      accept: {
        'audio/*': ['.mp3', '.wav', '.m4a', '.ogg']
      },
      onDrop: (files) => setCloneFiles(files),
      multiple: true
    });

    const cloneVoice = async () => {
      if (!voiceName.trim() || cloneFiles.length === 0) {
        toast.error('Please provide a voice name and at least one audio file');
        return;
      }

      setIsCloning(true);
      try {
        const formData = new FormData();
        formData.append('voice_name', voiceName);
        formData.append('description', `Cloned voice: ${voiceName}`);
        formData.append('user_id', session.user_id || 'user_001');
        
        cloneFiles.forEach((file, index) => {
          formData.append('files', file);
        });

        const response = await axios.post(`${API}/voices/clone`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        toast.success(`Voice "${voiceName}" cloned successfully!`);
        setVoiceName('');
        setCloneFiles([]);
        fetchClonedVoices(); // Refresh the list
      } catch (error) {
        console.error('Error cloning voice:', error);
        toast.error('Failed to clone voice');
      } finally {
        setIsCloning(false);
      }
    };

    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-2">Voice Name</label>
          <Input
            value={voiceName}
            onChange={(e) => setVoiceName(e.target.value)}
            placeholder="e.g., My Voice, Partner's Voice"
            className="mb-3"
          />
        </div>

        <div 
          {...getCloneRootProps()} 
          className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
            isCloneDragActive ? 'border-purple-400 bg-purple-50' : 'border-gray-300 hover:border-purple-400'
          }`}
        >
          <input {...getCloneInputProps()} />
          <User className="w-8 h-8 mx-auto mb-2 text-gray-400" />
          <p className="text-sm text-gray-600">
            {isCloneDragActive ? 'Drop voice samples here...' : 'Upload voice samples (2-5 files recommended)'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Best quality: 10-30 seconds each, clear speech, no background noise
          </p>
        </div>

        {cloneFiles.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Selected files ({cloneFiles.length}):</p>
            {cloneFiles.map((file, index) => (
              <div key={index} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                <span className="text-sm">{file.name}</span>
                <span className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)}MB</span>
              </div>
            ))}
          </div>
        )}

        <Button
          onClick={cloneVoice}
          disabled={isCloning || !voiceName.trim() || cloneFiles.length === 0}
          className="w-full bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700"
        >
          {isCloning ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
              Cloning Voice...
            </>
          ) : (
            <>
              <User className="w-4 h-4 mr-2" />
              Clone Voice
            </>
          )}
        </Button>
      </div>
    );
  };

  const runAnalysis = async () => {
    try {
      const conversationText = messages.map(m => 
        `${m.user ? 'User: ' + m.user : ''}${m.ai ? 'AI: ' + m.ai : ''}`
      ).join('\n');
      
      const response = await axios.post(`${API}/analyze/audio`, {
        session_id: session.id,
        analysis_type: session.session_type.split('_')[0],
        transcribed_text: conversationText
      });
      
      setAnalysis(response.data);
      toast.success('Analysis completed');
    } catch (error) {
      console.error('Error running analysis:', error);
      toast.error('Failed to run analysis');
    }
  };

  return (
    <div className="min-h-screen relative">
      {/* Background overlay for better readability */}
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50/95 via-slate-50/50 to-orange-50/50"></div>
      <div className="container mx-auto px-6 py-8 max-w-6xl relative z-10">
        <div className="mb-6">
          <Button onClick={onBack} variant="outline" className="mb-4" data-testid="back-to-dashboard">
            ← Back to Dashboard
          </Button>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">{session.title}</h1>
              <p className="text-gray-600 mt-1">
                {session.session_type.replace('_', ' ')}
              </p>
            </div>
            <Badge 
              variant="outline" 
              className={`px-3 py-1 ${
                session.status === 'active' ? 'border-green-500 text-green-700' : 'border-gray-500'
              }`}
            >
              {session.status}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Chat Area */}
          <div className="lg:col-span-2">
            <Card className="h-[600px] flex flex-col bg-white/95 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageCircle className="w-5 h-5" />
                  Conversation
                </CardTitle>
              </CardHeader>
              
              <CardContent className="flex-1 flex flex-col">
                <div className="flex-1 overflow-y-auto mb-4 space-y-4" data-testid="chat-messages">
                  {messages.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-gray-500">
                      <div className="text-center">
                        <MessageCircle className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                        <p>Start your conversation...</p>
                      </div>
                    </div>
                  ) : (
                    messages.map((message, index) => (
                      <div key={index} className="space-y-2">
                        {message.user && (
                          <div className="flex justify-end">
                            <div className="bg-gradient-to-r from-rose-500 to-pink-600 text-white rounded-2xl rounded-tr-md px-4 py-2 max-w-md">
                              <p>{message.user}</p>
                            </div>
                          </div>
                        )}
                        {message.ai && (
                          <div className="flex justify-start">
                            <div className="bg-white border rounded-2xl rounded-tl-md px-4 py-2 max-w-md shadow-sm">
                              <p className="text-gray-800">{message.ai}</p>
                              {message.audioUrl && message.audioUrl !== "data:audio/mpeg;base64,placeholder" && (
                                <div className="mt-2 flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      const audio = new Audio(message.audioUrl);
                                      audio.play();
                                    }}
                                    className="flex items-center gap-1"
                                  >
                                    <Volume2 className="w-3 h-3" />
                                    Play Voice Response
                                  </Button>
                                  <span className="text-xs text-gray-500">
                                    {availableVoices.find(v => v.voice_id === message.voiceId)?.name || 'AI Voice'}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <Separator className="my-4" />
                
                {/* Message Input */}
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <Textarea
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyPress={handleKeyPress}
                      placeholder="Type your message here..."
                      className="flex-1 min-h-[60px] resize-none"
                      disabled={isLoading}
                      data-testid="message-input"
                    />
                    <Button
                      onClick={sendMessage}
                      disabled={isLoading || !newMessage.trim()}
                      className="bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700"
                      data-testid="send-message-btn"
                    >
                      {isLoading ? (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                      ) : (
                        'Send'
                      )}
                    </Button>
                  </div>
                  
                  {/* Voice Mode Toggle */}
                  <div className="flex items-center gap-2 mb-4">
                    <Button
                      onClick={() => setIsVoiceMode(!isVoiceMode)}
                      variant={isVoiceMode ? "default" : "outline"}
                      size="sm"
                      className={isVoiceMode ? "bg-gradient-to-r from-purple-500 to-indigo-600" : ""}
                    >
                      <Waves className="w-4 h-4 mr-2" />
                      {isVoiceMode ? 'Voice Mode ON' : 'Enable Voice Mode'}
                    </Button>
                    
                    {isVoiceMode && (
                      <select 
                        value={selectedVoice} 
                        onChange={(e) => setSelectedVoice(e.target.value)}
                        className="px-3 py-1 border rounded-md text-sm"
                      >
                        <option value="21m00Tcm4TlVGMLaFGOy">Dr. Sarah (Warm Female)</option>
                        <option value="AZnzlk1XvdvUeBnXmlld">Dr. Michael (Calm Male)</option>
                        {clonedVoices.map(voice => (
                          <option key={voice.voice_id} value={voice.voice_id}>
                            {voice.voice_name} (Cloned)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  
                  <Tabs defaultValue="audio" className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="audio">Audio Input</TabsTrigger>
                      <TabsTrigger value="voice-clone">Voice Clone</TabsTrigger>
                      <TabsTrigger value="analysis">Analysis</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="audio">
                      <AudioRecorder />
                    </TabsContent>
                    
                    <TabsContent value="voice-clone">
                      <VoiceCloning />
                    </TabsContent>
                    
                    <TabsContent value="analysis">
                      <Button
                        onClick={runAnalysis}
                        variant="outline"
                        className="w-full"
                        data-testid="run-analysis-btn"
                      >
                        <Brain className="w-4 h-4 mr-2" />
                        Run AI Analysis
                      </Button>
                    </TabsContent>
                  </Tabs>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Analysis Panel */}
          <div className="space-y-6">
            {analysis && (
              <Card className="bg-white/95 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Brain className="w-5 h-5 text-purple-600" />
                    AI Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {analysis.health_score && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium">Relationship Health</span>
                        <Badge variant={analysis.health_score >= 7 ? "default" : "destructive"}>
                          {analysis.health_score}/10
                        </Badge>
                      </div>
                      <Progress value={analysis.health_score * 10} className="h-2" />
                    </div>
                  )}
                  
                  {analysis.tone && (
                    <div>
                      <h4 className="font-semibold mb-2">Emotional Tone</h4>
                      <p className="text-sm text-gray-600">{analysis.tone}</p>
                    </div>
                  )}
                  
                  {analysis.strategies && (
                    <div>
                      <h4 className="font-semibold mb-2 flex items-center gap-2">
                        <Lightbulb className="w-4 h-4" />
                        Strategies
                      </h4>
                      <ul className="space-y-1">
                        {(Array.isArray(analysis.strategies) ? analysis.strategies : [analysis.strategies]).slice(0, 3).map((strategy, idx) => (
                          <li key={idx} className="text-sm text-gray-600 flex items-start gap-2">
                            <CheckCircle className="w-3 h-3 mt-1 text-green-500 flex-shrink-0" />
                            {strategy}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            
            {session.session_type === 'crisis_support' && (
              <Card className="border-red-200 bg-white/95 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-red-700">
                    <AlertTriangle className="w-5 h-5" />
                    Crisis Support
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      If you're in immediate danger, please contact emergency services or a crisis hotline.
                    </AlertDescription>
                  </Alert>
                  
                  <Button 
                    className="w-full mt-4 bg-red-600 hover:bg-red-700" 
                    data-testid="emergency-help-btn"
                  >
                    <Phone className="w-4 h-4 mr-2" />
                    Get Emergency Help
                  </Button>
                </CardContent>
              </Card>
            )}
            
            {/* Voice Settings */}
            <Card className="bg-white/95 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5 text-purple-600" />
                  Voice Settings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Voice Mode:</span>
                  <Badge variant={isVoiceMode ? "default" : "outline"}>
                    {isVoiceMode ? 'ON' : 'OFF'}
                  </Badge>
                </div>
                
                <div>
                  <label className="text-sm font-medium mb-2 block">AI Counselor Voice</label>
                  <select 
                    value={selectedVoice} 
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md text-sm"
                    disabled={!isVoiceMode}
                  >
                    <option value="21m00Tcm4TlVGMLaFGOy">Dr. Sarah (Warm Female)</option>
                    <option value="AZnzlk1XvdvUeBnXmlld">Dr. Michael (Calm Male)</option>
                    {clonedVoices.map(voice => (
                      <option key={voice.voice_id} value={voice.voice_id}>
                        {voice.voice_name} (Cloned)
                      </option>
                    ))}
                  </select>
                </div>

                {clonedVoices.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">Your Cloned Voices</h4>
                    <div className="space-y-2">
                      {clonedVoices.slice(0, 3).map(voice => (
                        <div key={voice.voice_id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                          <span className="text-sm">{voice.voice_name}</span>
                          <Badge variant="outline" className="text-xs">Cloned</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
            
            <Card className="bg-white/95 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  Session Info
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Date removed as requested */}
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Messages:</span>
                  <span>{messages.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Type:</span>
                  <Badge variant="outline">{session.session_type.replace('_', ' ')}</Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Voice Mode:</span>
                  <Badge variant={isVoiceMode ? "default" : "secondary"}>
                    {isVoiceMode ? 'Active' : 'Text Only'}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

// Main App Component
function App() {
  const [currentUser] = useState('user_001'); // In production, get from auth
  const [currentSession, setCurrentSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate loading
    setTimeout(() => setIsLoading(false), 1000);
    
    // Test backend connection
    const testConnection = async () => {
      try {
        const response = await axios.get(`${API}/`);
        console.log('Backend connected:', response.data);
      } catch (error) {
        console.error('Backend connection failed:', error);
        toast.error('Unable to connect to backend services');
      }
    };
    testConnection();
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen relative flex items-center justify-center">
        {/* Background overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-50/95 via-slate-50/90 to-orange-50/95"></div>
        <div className="text-center relative z-10">
          <div className="bg-gradient-to-r from-blue-500 to-indigo-600 p-6 rounded-3xl mb-6 w-fit mx-auto">
            <Heart className="w-16 h-16 text-white animate-pulse" />
          </div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent mb-4">
            CoupleAI
          </h1>
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading your relationship companion...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={
            currentSession ? (
              <SessionDetail 
                session={currentSession} 
                onBack={() => setCurrentSession(null)} 
              />
            ) : (
              <Dashboard 
                currentUser={currentUser} 
                onSessionSelect={setCurrentSession} 
              />
            )
          } />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;