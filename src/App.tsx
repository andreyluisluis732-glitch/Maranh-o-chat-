import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { 
  PhoneOff,
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Send, 
  SkipForward, 
  MessageSquare, 
  User,
  Users,
  Monitor,
  X,
  Globe,
  MapPin,
  Camera,
  Image as ImageIcon,
  Plus,
  Heart,
  MessageCircle,
  Trash2,
  Edit2,
  MoreVertical,
  Music,
  Search,
  Play,
  Pause,
  Volume2,
  Sparkles,
  Mic as MicIcon,
  Settings,
  Shield,
  BarChart2,
  Trash,
  Mail,
  Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { auth, db } from './firebase';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  serverTimestamp,
  getDocFromServer,
  getDoc,
  setDoc,
  doc,
  deleteDoc,
  updateDoc
} from 'firebase/firestore';

interface Message {
  id: string;
  text?: string;
  url?: string;
  type: 'text' | 'image' | 'video' | 'system';
  sender: 'me' | 'partner' | 'system';
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isPaired, setIsPaired] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [showUserList, setShowUserList] = useState(false);
  const [activeTab, setActiveTab] = useState<'video' | 'chat' | 'admin'>('video');
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [audioRecorder, setAudioRecorder] = useState<MediaRecorder | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<{ id: string, location: string, status: 'online' | 'waiting' | 'busy' }[]>([]);
  const [sharedPhotos, setSharedPhotos] = useState<{ id: string, userId: string, url: string, location: string, timestamp: number, music?: any }[]>([]);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [photoComments, setPhotoComments] = useState<{ id: string, userId: string, userName: string, text: string, timestamp: number }[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [activeOptionsMenuPhotoId, setActiveOptionsMenuPhotoId] = useState<string | null>(null);
  const [longPressTimer, setLongPressTimer] = useState<NodeJS.Timeout | null>(null);
  const [musicSearchQuery, setMusicSearchQuery] = useState('');
  const [musicSearchResults, setMusicSearchResults] = useState<any[]>([]);
  const [isSearchingMusic, setIsSearchingMusic] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState<any | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [showEffectsModal, setShowEffectsModal] = useState(false);
  const [selectedEffect, setSelectedEffect] = useState<string>('none');
  const [isListening, setIsListening] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [playingPhotoId, setPlayingPhotoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginName, setLoginName] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [connStatus, setConnStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const locationRef = useRef<string | null>(null);
  const iceCandidateQueue = useRef<RTCIceCandidateInit[]>([]);
  const [viewProfileId, setViewProfileId] = useState<string | null>(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileData, setProfileData] = useState<any>(null);
  const [photoDescription, setPhotoDescription] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const partnerIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const configuration: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  const detectLocation = async () => {
    setIsLocating(true);
    setError(null);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
      });

      const { latitude, longitude } = position.coords;
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
      const data = await response.json();
      
      const state = data.address?.state || "Global";
      setLocation(state);
      locationRef.current = state;
      
      if (state !== "Maranhão") {
        setMessages(prev => [...prev, { 
          id: 'sys-loc-warn', 
          text: `Aviso: Você está em ${state}. Este site é focado em pessoas do Maranhão.`, 
          sender: 'system' 
        }]);
      } else {
        setMessages(prev => [...prev, { 
          id: 'sys-loc-ok', 
          text: 'Localização confirmada: Maranhão! Você será pareado com outros maranhenses.', 
          sender: 'system' 
        }]);
      }
    } catch (err) {
      console.error('Location error:', err);
      // Don't set error state here, just fallback to Global
      setLocation("Global");
      locationRef.current = "Global";
    } finally {
      setIsLocating(false);
    }
  };

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    const newSocket = io({
      transports: ['websocket', 'polling']
    });
    setSocket(newSocket);

    setMessages([{ id: 'sys-init', text: 'Conectando ao servidor...', sender: 'system' }]);
    setConnStatus('connecting');

    newSocket.on('connect', () => {
      setConnStatus('connected');
      setMessages(prev => [...prev, { id: 'sys-conn', text: 'Conectado! Clique em INICIAR para conversar.', sender: 'system' }]);
    });

    newSocket.on('connect_error', (err) => {
      console.error('Socket error:', err);
      setConnStatus('disconnected');
      setError('Erro de conexão com o servidor. Tente atualizar a página.');
    });

    newSocket.on('paired', async ({ partnerId, initiator }) => {
      console.log('Paired with:', partnerId, 'Initiator:', initiator);
      partnerIdRef.current = partnerId;
      setIsPaired(true);
      setIsWaiting(false);
      const locText = locationRef.current === "Maranhão" ? "do Maranhão" : "";
      setMessages(prev => [...prev, { 
        id: Date.now().toString(), 
        text: `Você está conversando com um estranho ${locText}!`, 
        sender: 'system' 
      }]);
      
      if (initiator) {
        await createOffer(newSocket, partnerId);
      }
    });

    newSocket.on('waiting', () => {
      setIsWaiting(true);
      setIsPaired(false);
      const locText = locationRef.current === "Maranhão" ? "do Maranhão" : "";
      setMessages(prev => [...prev, { 
        id: 'sys-waiting-' + Date.now(), 
        text: `Procurando alguém ${locText}...`, 
        sender: 'system' 
      }]);
    });

    newSocket.on('signal', async ({ from, signal }) => {
      if (!peerConnection.current) createPeerConnection(newSocket, from);
      
      const pc = peerConnection.current!;
      
      try {
        if (signal.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          newSocket.emit('signal', { to: from, signal: answer });
          
          // Process queued candidates
          while (iceCandidateQueue.current.length > 0) {
            const candidate = iceCandidateQueue.current.shift()!;
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
        } else if (signal.type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal));
          
          // Process queued candidates
          while (iceCandidateQueue.current.length > 0) {
            const candidate = iceCandidateQueue.current.shift()!;
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
        } else if (signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            iceCandidateQueue.current.push(signal.candidate);
          }
        }
      } catch (err) {
        console.error('Signaling error:', err);
      }
    });

    newSocket.on('message', (msg: any) => {
      const content = msg.text;
      if (typeof content === 'string') {
        setMessages(prev => [...prev, { id: Date.now().toString(), text: content, type: 'text', sender: 'partner' }]);
      } else {
        setMessages(prev => [...prev, { id: Date.now().toString(), ...content, sender: 'partner' }]);
      }
    });

    newSocket.on('user-list', (users) => {
      setOnlineUsers(users);
    });

    newSocket.on('reset', () => {
      setMessages([]);
      setIsPaired(false);
      setRemoteStream(null);
      cleanupPeer();
    });

    newSocket.on('partner-disconnected', () => {
      cleanupPeer();
      setIsPaired(false);
      setMessages(prev => [...prev, { id: Date.now().toString(), text: 'O parceiro desconectou.', sender: 'system' }]);
      newSocket.emit('join-queue', locationRef.current || "Maranhão");
    });

    newSocket.on('reset', () => {
      cleanupPeer();
      setIsPaired(false);
      newSocket.emit('join-queue', locationRef.current || "Maranhão");
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady) return;

    const q = query(collection(db, 'photos'), orderBy('timestamp', 'desc'), limit(50));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const photos = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as any[];
      setSharedPhotos(photos);
    }, (err) => {
      console.error("Firestore error:", err);
      if (err.message.includes('insufficient permissions')) {
        setError("Erro de permissão no mural. Você precisa estar logado.");
      }
    });

    return () => unsubscribe();
  }, [isAuthReady]);

  useEffect(() => {
    if (!selectedPhotoId) {
      setPhotoComments([]);
      return;
    }

    const q = query(
      collection(db, 'photos', selectedPhotoId, 'comments'),
      orderBy('timestamp', 'asc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const comments = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as any[];
      setPhotoComments(comments);
    }, (err) => {
      console.error("Comments fetch error:", err);
    });

    return () => unsubscribe();
  }, [selectedPhotoId]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const startMedia = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Seu navegador não suporta acesso à câmera ou esta funcionalidade está bloqueada.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        }, 
        audio: true 
      });
      setLocalStream(stream);
      return stream;
    } catch (err: any) {
      console.error('Error accessing media devices:', err);
      let msg = 'Erro ao acessar a câmera. Verifique se você deu permissão.';
      if (err.name === 'NotAllowedError') msg = 'Permissão de câmera negada. Por favor, habilite o acesso nas configurações do navegador.';
      if (err.name === 'NotFoundError') msg = 'Nenhuma câmera encontrada no seu dispositivo.';
      setError(msg);
      return null;
    }
  };

  const createPeerConnection = (socketInstance: Socket, to: string) => {
    const pc = new RTCPeerConnection(configuration);
    peerConnection.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socketInstance.emit('signal', { to, signal: { candidate: event.candidate } });
      }
    };

    pc.ontrack = (event) => {
      console.log('Received remote track');
      const stream = event.streams[0] || new MediaStream([event.track]);
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
      setRemoteStream(stream);
    };

    if (localStream) {
      localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
    }

    return pc;
  };

  const createOffer = async (socketInstance: Socket, to: string) => {
    const pc = createPeerConnection(socketInstance, to);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socketInstance.emit('signal', { to, signal: offer });
  };

  const cleanupPeer = () => {
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    iceCandidateQueue.current = [];
    setRemoteStream(null);
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  };

  const handleHangUp = () => {
    cleanupPeer();
    if (partnerIdRef.current) {
      socket?.emit('leave-room', partnerIdRef.current);
      partnerIdRef.current = null;
    }
    socket?.emit('leave-queue');
    setIsPaired(false);
    setIsWaiting(false);
    setRemoteStream(null);
    setMessages([]);
  };

  const startAudioRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/ogg; codecs=opus' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          socket?.emit('message', { text: '[Áudio]', audio: base64, type: 'text' });
          setMessages(prev => [...prev, { id: Date.now().toString(), text: '[Áudio]', sender: 'me', audio: base64, type: 'text' } as any]);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setAudioRecorder(recorder);
      setIsRecordingAudio(true);
    } catch (err) {
      console.error('Audio recording error:', err);
      setError('Não foi possível acessar o microfone para gravar áudio.');
    }
  };

  const stopAudioRecording = () => {
    if (audioRecorder) {
      audioRecorder.stop();
      setIsRecordingAudio(false);
      setAudioRecorder(null);
    }
  };

  const handleStart = async () => {
    // Start media concurrently with location detection
    const mediaPromise = localStream ? Promise.resolve(localStream) : startMedia();
    
    if (!location) {
      // Don't await here to avoid blocking the camera if location hangs
      detectLocation();
    }
    
    const stream = await mediaPromise;
    
    if (stream && socket) {
      socket.emit('join-queue', locationRef.current || "Maranhão");
      setIsWaiting(true);
    } else if (!stream) {
      setError('Não foi possível acessar sua câmera. Verifique as permissões do navegador.');
    }
  };

  const stopCamera = () => {
    localStream?.getTracks().forEach(track => track.stop());
    setLocalStream(null);
    handleHangUp();
  };

  const handleNext = () => {
    cleanupPeer();
    setIsPaired(false);
    setRemoteStream(null);
    setMessages([]);
    if (socket) {
      socket.emit('next');
      setIsWaiting(true);
    }
  };

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !socket || !isPaired) return;

    setIsUploadingMedia(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const type = file.type.startsWith('image/') ? 'image' : 'video';
      
      socket.emit('message', { url: base64, type });
      setMessages(prev => [...prev, { 
        id: Date.now().toString(), 
        url: base64, 
        type, 
        sender: 'me' 
      } as any]);
      setIsUploadingMedia(false);
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const sendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;
    
    if (!socket || !isPaired) {
      setMessages(prev => [...prev, { 
        id: Date.now().toString(), 
        text: "Você precisa estar conectado a alguém para enviar mensagens.", 
        type: 'text', 
        sender: 'system' 
      } as any]);
      return;
    }

    socket.emit('message', { text: inputText, type: 'text' });
    setMessages(prev => [...prev, { id: Date.now().toString(), text: inputText, type: 'text', sender: 'me' } as any]);
    setInputText('');
  };

  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  };

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setShowLoginModal(false);
    } catch (err: any) {
      console.error("Login error:", err);
      setError("Erro ao fazer login com Google.");
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) return;
    setAuthLoading(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
      setShowLoginModal(false);
      setLoginEmail('');
      setLoginPassword('');
    } catch (err: any) {
      console.error("Email login error:", err);
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        setError("E-mail ou senha incorretos.");
      } else {
        setError("Erro ao fazer login. Verifique seus dados.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword || !loginName) return;
    setAuthLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, loginEmail, loginPassword);
      await updateProfile(userCredential.user, {
        displayName: loginName
      });
      setShowLoginModal(false);
      setLoginEmail('');
      setLoginPassword('');
      setLoginName('');
    } catch (err: any) {
      console.error("Email signup error:", err);
      if (err.code === 'auth/email-already-in-use') {
        setError("Este e-mail já está em uso.");
      } else if (err.code === 'auth/weak-password') {
        setError("A senha deve ter pelo menos 6 caracteres.");
      } else {
        setError("Erro ao criar conta. Tente novamente.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const searchMusic = async (queryStr: string) => {
    if (!queryStr.trim()) return;
    setIsSearchingMusic(true);
    try {
      const response = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(queryStr)}&media=music&limit=10`);
      const data = await response.json();
      const results = data.results.map((item: any) => ({
        id: item.trackId,
        title: item.trackName,
        artist: item.artistName,
        previewUrl: item.previewUrl,
        artworkUrl: item.artworkUrl100
      }));
      setMusicSearchResults(results);
    } catch (err) {
      console.error("Music search error:", err);
      setError("Erro ao buscar música.");
    } finally {
      setIsSearchingMusic(false);
    }
  };

  const PHOTO_EFFECTS = [
    { id: 'none', name: 'Normal', filter: 'none' },
    { id: 'grayscale', name: 'P&B', filter: 'grayscale(100%)' },
    { id: 'sepia', name: 'Sépia', filter: 'sepia(100%)' },
    { id: 'vibrant', name: 'Vibrante', filter: 'saturate(200%)' },
    { id: 'cool', name: 'Frio', filter: 'hue-rotate(180deg) saturate(150%)' },
    { id: 'warm', name: 'Quente', filter: 'sepia(30%) saturate(150%) hue-rotate(-30deg)' },
    { id: 'bright', name: 'Brilho', filter: 'brightness(130%)' },
    { id: 'retro', name: 'Retro', filter: 'contrast(120%) brightness(90%) sepia(20%)' },
  ];

  const startVoiceSearch = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Seu navegador não suporta busca por voz.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setMusicSearchQuery(transcript);
      searchMusic(transcript);
    };

    recognition.start();
  };

  // Profile Logic
  useEffect(() => {
    if (viewProfileId) {
      const fetchProfile = async () => {
        try {
          const userDoc = await getDoc(doc(db, 'users', viewProfileId));
          if (userDoc.exists()) {
            setProfileData(userDoc.data());
          } else {
            // If viewing own profile and it doesn't exist yet, use currentUser data
            if (viewProfileId === currentUser?.uid) {
              setProfileData({
                uid: currentUser.uid,
                displayName: currentUser.displayName || 'Usuário',
                photoURL: currentUser.photoURL || '',
                bio: '',
                location: location || 'Maranhão'
              });
            }
          }
        } catch (err) {
          console.error("Error fetching profile:", err);
        }
      };
      fetchProfile();
    } else {
      setProfileData(null);
      setIsEditingProfile(false);
    }
  }, [viewProfileId, currentUser, location]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !profileData) return;

    try {
      await setDoc(doc(db, 'users', currentUser.uid), {
        ...profileData,
        uid: currentUser.uid,
        lastSeen: Date.now()
      }, { merge: true });
      setIsEditingProfile(false);
    } catch (err) {
      console.error("Error updating profile:", err);
      setError("Erro ao atualizar perfil.");
    }
  };

  const handleProfilePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setProfileData((prev: any) => ({ ...prev, photoURL: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!currentUser) {
      setError("Você precisa fazer login para postar fotos.");
      return;
    }
    if (file) {
      if (file.size > 1.5 * 1024 * 1024) {
        setError("A foto deve ter no máximo 1.5MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setPendingPhoto(reader.result as string);
        setShowEffectsModal(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const confirmEffects = () => {
    setShowEffectsModal(false);
    setShowMusicModal(true);
  };

  const confirmPhotoUpload = async () => {
    if (!currentUser) return;
    setIsUploading(true);
    try {
      if (editingPhotoId) {
        // Update existing photo music
        await updateDoc(doc(db, 'photos', editingPhotoId), {
          music: selectedMusic || null
        });
        setEditingPhotoId(null);
      } else if (pendingPhoto) {
        // Create new photo
        await addDoc(collection(db, 'photos'), {
          userId: currentUser.uid,
          userName: currentUser.displayName || "Maranhense",
          userPhoto: currentUser.photoURL || "",
          url: pendingPhoto,
          location: location || "Maranhão",
          timestamp: Date.now(),
          likes: 0,
          music: selectedMusic || null,
          effect: selectedEffect,
          description: photoDescription
        });
        setPendingPhoto(null);
        setSelectedEffect('none');
        setPhotoDescription('');
      }
      setSelectedMusic(null);
      setShowMusicModal(false);
      setMusicSearchQuery('');
      setMusicSearchResults([]);
      setIsUploading(false);
    } catch (err) {
      console.error("Error updating/posting photo:", err);
      setError("Erro ao salvar foto no mural.");
      setIsUploading(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedPhotoId || !newCommentText.trim()) return;

    try {
      await addDoc(collection(db, 'photos', selectedPhotoId, 'comments'), {
        userId: currentUser.uid,
        userName: currentUser.displayName || "Maranhense",
        userPhoto: currentUser.photoURL || "",
        text: newCommentText.trim(),
        timestamp: Date.now()
      });
      setNewCommentText('');
    } catch (err) {
      console.error("Error posting comment:", err);
      setError("Erro ao postar comentário.");
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!window.confirm("Tem certeza que deseja excluir esta foto?")) return;
    try {
      await deleteDoc(doc(db, 'photos', photoId));
    } catch (err) {
      console.error("Error deleting photo:", err);
      setError("Erro ao excluir foto.");
    }
  };

  const handleEditPhoto = async (photoId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!currentUser || !file) return;

    if (file.size > 1 * 1024 * 1024) {
      setError("A foto deve ter no máximo 1MB");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        await updateDoc(doc(db, 'photos', photoId), {
          url: reader.result,
          timestamp: Date.now() // Optional: update timestamp on edit
        });
        setEditingPhotoId(null);
      } catch (err) {
        console.error("Error updating photo:", err);
        setError("Erro ao editar foto.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLongPressStart = (photoId: string) => {
    if (currentUser?.uid !== sharedPhotos.find(p => p.id === photoId)?.userId) return;
    
    const timer = setTimeout(() => {
      setActiveOptionsMenuPhotoId(photoId);
      if (navigator.vibrate) navigator.vibrate(50);
    }, 600);
    setLongPressTimer(timer);
  };

  const handleLongPressEnd = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      setLongPressTimer(null);
    }
  };

  const toggleMusic = (photoId: string) => {
    if (playingPhotoId === photoId) {
      setPlayingPhotoId(null);
    } else {
      setPlayingPhotoId(photoId);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsVideoOff(!isVideoOff);
    }
  };

  return (
    <div className="h-screen bg-[#0a0a0a] text-white font-sans selection:bg-orange-500 selection:text-white flex flex-col overflow-hidden">
      {/* Header */}
      <header className={cn(
        "h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#0a0a0a] z-[60] relative transition-all duration-500",
        isPaired && activeTab === 'video' && "h-0 border-none overflow-hidden opacity-0 pointer-events-none"
      )}>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-500 rounded flex items-center justify-center shadow-lg shadow-orange-500/20">
              <MapPin className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-sm font-black tracking-widest uppercase italic leading-none">Maranhão Chat</h1>
              <span className="text-[8px] font-mono text-orange-500 uppercase tracking-widest mt-0.5">Live Network v1.1</span>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-4 border-l border-white/10 pl-6">
            <div className="flex flex-col">
              <span className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest">Status</span>
              <div className="flex items-center gap-1.5">
                <div className={cn("w-1.5 h-1.5 rounded-full animate-pulse", connStatus === 'connected' ? "bg-green-500" : "bg-red-500")} />
                <span className="text-[10px] font-bold uppercase tracking-tighter">{connStatus === 'connected' ? 'Servidor Online' : 'Desconectado'}</span>
              </div>
            </div>
            <div className="flex flex-col">
              <span className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest">Localização</span>
              <span className="text-[10px] font-bold uppercase tracking-tighter text-zinc-300">{isLocating ? "Localizando..." : (location || "Maranhão")}</span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setActiveTab('video')}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded border transition-all active:scale-95",
              activeTab === 'video' ? "bg-orange-500 border-orange-500 text-white" : "bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10"
            )}
          >
            <Video className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Ligação</span>
          </button>

          <button 
            onClick={() => setActiveTab('chat')}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded border transition-all active:scale-95",
              activeTab === 'chat' ? "bg-orange-500 border-orange-500 text-white" : "bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10"
            )}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Chat</span>
          </button>

          {currentUser?.email === 'andreyluisluis732@gmail.com' && (
            <button 
              onClick={() => setActiveTab('admin')}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded border transition-all active:scale-95",
                activeTab === 'admin' ? "bg-red-500 border-red-500 text-white" : "bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10"
              )}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Admin</span>
            </button>
          )}

          <div className="w-px h-6 bg-white/10 mx-2" />

          <button 
            onClick={() => setShowUserList(!showUserList)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded border transition-all active:scale-95",
              showUserList ? "bg-zinc-700 border-zinc-600 text-white" : "bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10"
            )}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Online ({onlineUsers.length})</span>
          </button>

          {currentUser ? (
            <div className="flex items-center gap-3 border-l border-white/10 pl-4 ml-2">
              <button 
                onClick={() => setViewProfileId(currentUser.uid)}
                className="w-8 h-8 rounded bg-zinc-800 border border-white/10 overflow-hidden hover:scale-110 transition-transform"
              >
                {currentUser.photoURL && <img src={currentUser.photoURL} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
              </button>
              <button onClick={() => auth.signOut()} className="text-[8px] font-mono text-orange-500 uppercase hover:underline">Sair</button>
            </div>
          ) : (
            <button 
              onClick={() => setShowLoginModal(true)}
              className="ml-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 rounded text-[10px] font-bold uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-orange-500/20"
            >
              Entrar
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-row relative overflow-hidden bg-[#050505]">
        {error && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4">
            <div className="bg-red-500 text-white px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce">
              <VideoOff className="w-5 h-5 shrink-0" />
              <p className="text-sm font-bold">{error}</p>
              <button onClick={() => setError(null)} className="ml-auto">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* User List Sidebar (Left) */}
        <AnimatePresence>
          {showUserList && (
            <motion.div 
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute inset-y-0 left-0 w-full md:relative md:w-[280px] bg-[#0f0f0f] border-r border-white/10 flex flex-col z-50 shadow-2xl"
            >
              <div className="h-16 border-b border-white/10 flex items-center justify-between px-6 shrink-0">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-orange-500" />
                  <span className="text-xs font-bold uppercase tracking-widest">Online Agora</span>
                </div>
                <button 
                  onClick={() => setShowUserList(false)}
                  className="p-2 hover:bg-white/5 rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-thumb-white/10">
                {onlineUsers.map((user) => (
                  <button 
                    key={user.id}
                    onClick={() => setViewProfileId(user.id)}
                    className="w-full flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:border-white/10 transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-zinc-800 rounded-full flex items-center justify-center text-[10px] font-bold text-zinc-500 group-hover:bg-orange-500/20 group-hover:text-orange-500 transition-colors">
                        {user.id.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-xs font-bold text-zinc-300">
                          {user.id === socket?.id ? "Você" : `Usuário ${user.id.substring(0, 4)}`}
                        </span>
                        <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500">
                          {user.location}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <div className={cn(
                        "w-2 h-2 rounded-full shadow-lg",
                        user.status === 'online' ? "bg-green-500 shadow-green-500/50" :
                        user.status === 'waiting' ? "bg-yellow-500 shadow-yellow-500/50" :
                        "bg-red-500 shadow-red-500/50"
                      )} />
                    </div>
                  </button>
                ))}
                {onlineUsers.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full opacity-20 py-20">
                    <Users className="w-12 h-12 mb-4" />
                    <p className="text-xs font-mono uppercase tracking-widest">Ninguém online</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area (Video & Chat Unified) */}
        {(activeTab === 'video' || activeTab === 'chat') && (
          <div className="flex-1 flex flex-col lg:flex-row relative overflow-hidden bg-[#050505]">
            
            {/* Video Section (Left/Main) */}
            <div className={cn(
              "flex-1 flex flex-col items-center justify-center p-0 transition-all duration-500",
              activeTab === 'chat' ? "hidden lg:flex lg:w-1/2 xl:w-2/5" : "flex w-full",
              isPaired && activeTab === 'video' && "absolute inset-0 z-50"
            )}>
              <div className="w-full h-full relative overflow-hidden bg-black group/video">
                {/* Video Display */}
                <div className="absolute inset-0 flex items-center justify-center">
                  {isPaired && remoteStream ? (
                    <video 
                      ref={remoteVideoRef} 
                      autoPlay 
                      playsInline 
                      className="w-full h-full object-cover"
                    />
                  ) : localStream ? (
                    <div className="w-full h-full relative">
                      <video 
                        ref={(el) => {
                          if (el && localStream) el.srcObject = localStream;
                        }}
                        autoPlay 
                        muted 
                        playsInline 
                        className={cn("w-full h-full object-cover", isVideoOff && "hidden")}
                      />
                      {isVideoOff && (
                        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
                          <VideoOff className="w-12 h-12 md:w-20 md:h-20 text-zinc-700" />
                        </div>
                      )}
                      
                      {/* Overlay when not paired */}
                      <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-6 p-12 text-center">
                        {isWaiting ? (
                          <div className="flex flex-col items-center gap-6">
                            <div className="relative">
                              <div className="w-24 h-24 border-4 border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
                              <Users className="absolute inset-0 m-auto w-10 h-10 text-orange-500 animate-pulse" />
                            </div>
                            <div className="space-y-1">
                              <p className="text-2xl font-bold uppercase tracking-tighter italic text-white">Procurando parceiro...</p>
                              <p className="text-[10px] font-mono text-zinc-300 uppercase tracking-widest">Conectando você ao melhor do Maranhão</p>
                            </div>
                            <button 
                              onClick={handleHangUp}
                              className="mt-4 px-8 py-3 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white rounded-full text-xs font-bold uppercase tracking-widest transition-all flex items-center gap-2 border border-white/10"
                            >
                              <X className="w-4 h-4" />
                              Cancelar Busca
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-8">
                            <div className="space-y-2">
                              <h2 className="text-3xl md:text-5xl font-black uppercase tracking-tighter italic text-white drop-shadow-2xl">Câmera Pronta!</h2>
                              <p className="text-zinc-200 text-xs md:text-sm font-mono uppercase tracking-widest drop-shadow-md">Você está visível. Inicie para encontrar alguém.</p>
                            </div>
                            <div className="flex flex-col sm:flex-row gap-4">
                              <button 
                                onClick={handleStart}
                                className="px-12 py-4 bg-orange-500 hover:bg-orange-600 rounded-full text-sm font-black uppercase tracking-widest transition-all transform hover:scale-105 active:scale-95 shadow-2xl shadow-orange-500/40 flex items-center gap-3"
                              >
                                <Play className="w-5 h-5 fill-current" />
                                INICIAR AGORA
                              </button>
                              <button 
                                onClick={stopCamera}
                                className="px-8 py-4 bg-zinc-800/80 hover:bg-zinc-700/80 backdrop-blur-md text-zinc-300 rounded-full text-sm font-bold uppercase tracking-widest transition-all border border-white/5"
                              >
                                DESLIGAR
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-4 md:gap-6 p-6 md:p-12 text-center bg-gradient-to-b from-zinc-900 to-black">
                      <div className="flex flex-col items-center gap-8">
                        <div className="w-24 h-24 bg-orange-500/10 rounded-full flex items-center justify-center animate-pulse">
                          <Video className="w-12 h-12 text-orange-500" />
                        </div>
                        <div className="space-y-2">
                          <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tighter italic">Maranhão Chat</h2>
                          <p className="text-zinc-500 text-xs md:text-sm font-mono uppercase tracking-widest max-w-[300px]">Ative sua câmera para começar a conhecer pessoas.</p>
                        </div>
                        <button 
                          onClick={handleStart}
                          className="px-12 py-4 bg-orange-500 hover:bg-orange-600 rounded-full text-sm font-black uppercase tracking-widest transition-all transform hover:scale-105 active:scale-95 shadow-2xl shadow-orange-500/40 flex items-center gap-3"
                        >
                          <Camera className="w-5 h-5" />
                          LIGAR CÂMERA
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Local Video (PIP) */}
                {localStream && (
                  <div className="absolute bottom-4 right-4 md:bottom-6 md:right-6 w-24 md:w-48 aspect-video bg-zinc-800 rounded-xl md:rounded-2xl overflow-hidden border-2 border-white/10 shadow-2xl z-20 group">
                    <video 
                      ref={localVideoRef} 
                      autoPlay 
                      muted 
                      playsInline 
                      className={cn("w-full h-full object-cover", isVideoOff && "hidden")}
                    />
                    {isVideoOff && (
                      <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
                        <VideoOff className="w-6 h-6 md:w-8 md:h-8 text-zinc-700" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-[8px] font-bold uppercase tracking-widest text-white px-2 py-1 bg-black/50 rounded">Você</span>
                    </div>
                  </div>
                )}

                {/* Controls Overlay */}
                {localStream && (
                  <div className="absolute bottom-4 md:bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-2 md:gap-4 z-30">
                    <button 
                      onClick={toggleMute}
                      className={cn(
                        "w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center transition-all active:scale-90 shadow-xl",
                        isMuted ? "bg-red-500 text-white" : "bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border border-white/10"
                      )}
                    >
                      {isMuted ? <MicOff className="w-4 h-4 md:w-5 md:h-5" /> : <Mic className="w-4 h-4 md:w-5 md:h-5" />}
                    </button>
                    <button 
                      onClick={toggleVideo}
                      className={cn(
                        "w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center transition-all active:scale-90 shadow-xl",
                        isVideoOff ? "bg-red-500 text-white" : "bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border border-white/10"
                      )}
                    >
                      {isVideoOff ? <VideoOff className="w-4 h-4 md:w-5 md:h-5" /> : <Video className="w-4 h-4 md:w-5 md:h-5" />}
                    </button>
                    {isPaired && activeTab === 'video' && (
                      <button 
                        onClick={() => setActiveTab('chat')}
                        className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center transition-all active:scale-90 shadow-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border border-white/10"
                        title="Ver Chat"
                      >
                        <MessageSquare className="w-4 h-4 md:w-5 md:h-5" />
                      </button>
                    )}
                    <button 
                      onClick={handleNext}
                      className="px-4 md:px-8 h-10 md:h-12 bg-orange-500 hover:bg-orange-600 text-white rounded-xl md:rounded-2xl font-black uppercase tracking-widest transition-all active:scale-90 shadow-xl shadow-orange-500/20 flex items-center gap-2"
                    >
                      <SkipForward className="w-4 h-4 md:w-5 md:h-5" />
                      <span className="text-[10px] md:text-sm">Próximo</span>
                    </button>
                    {isPaired && (
                      <button 
                        onClick={handleHangUp}
                        className="px-4 md:px-6 h-10 md:h-12 bg-red-500 hover:bg-red-600 text-white rounded-xl md:rounded-2xl flex items-center gap-2 transition-all active:scale-90 shadow-xl shadow-red-500/20"
                        title="Desligar"
                      >
                        <PhoneOff className="w-4 h-4 md:w-5 md:h-5" />
                        <span className="text-[10px] md:text-xs font-black uppercase tracking-widest">Sair</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Status Bar */}
              <div className="mt-6 md:mt-8 flex items-center gap-6 md:gap-8 opacity-40 grayscale hover:grayscale-0 transition-all">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  <span className="text-[10px] font-mono uppercase tracking-widest">P2P Encrypted</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-orange-500 rounded-full" />
                  <span className="text-[10px] font-mono uppercase tracking-widest">Maranhão Priority</span>
                </div>
              </div>
            </div>

            {/* Chat Section (Right/Sidebar) */}
            <div className={cn(
              "flex flex-col bg-[#050505] transition-all duration-500 border-l border-white/5",
              activeTab === 'video' ? "hidden lg:flex lg:w-[380px] xl:w-[450px]" : "flex w-full lg:w-[450px] xl:w-[500px]",
              isPaired && activeTab === 'video' && "lg:hidden"
            )}>
              <div className="flex-1 flex flex-col bg-[#0f0f0f] lg:m-4 lg:rounded-[2rem] overflow-hidden border border-white/10 shadow-2xl">
                {/* Chat Header */}
                <div className="h-16 border-b border-white/10 flex items-center justify-between px-6 shrink-0 bg-gradient-to-r from-orange-500/5 to-transparent">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-orange-500/10 rounded-xl flex items-center justify-center">
                      <MessageSquare className="w-5 h-5 text-orange-500" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-widest">Chat do Maranhão</h3>
                      <p className="text-[10px] text-zinc-500 uppercase tracking-tighter">
                        {isPaired ? "Conectado com parceiro" : "Procurando parceiro..."}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {isWaiting && (
                      <button 
                        onClick={handleHangUp}
                        className="p-2 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-xl transition-all active:scale-90 border border-red-500/20 flex items-center gap-2"
                        title="Parar de Procurar"
                      >
                        <X className="w-4 h-4" />
                        <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Parar</span>
                      </button>
                    )}
                    <button 
                      onClick={handleNext}
                      className="p-2 bg-white/5 hover:bg-orange-500 hover:text-white text-zinc-400 rounded-xl transition-all active:scale-90 border border-white/5 flex items-center gap-2"
                      title="Próximo Parceiro"
                    >
                      <SkipForward className="w-4 h-4" />
                      <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Próximo</span>
                    </button>
                    <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
                      {onlineUsers.length} Online
                    </span>
                  </div>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-thin scrollbar-thumb-white/10 bg-[#0a0a0a] relative">
                  {/* Remote Video PIP for Mobile (when in chat tab) */}
                  {isPaired && remoteStream && activeTab === 'chat' && (
                    <div className="lg:hidden absolute top-4 right-4 w-32 aspect-video bg-zinc-900 rounded-2xl overflow-hidden border-2 border-white/10 shadow-2xl z-20">
                      <video 
                        autoPlay 
                        playsInline 
                        ref={(el) => {
                          if (el && remoteStream) el.srcObject = remoteStream;
                        }}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                        <span className="text-[8px] font-bold uppercase tracking-widest text-white drop-shadow-md">Ao Vivo</span>
                      </div>
                    </div>
                  )}

                  {messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center px-12">
                      {isWaiting ? (
                        <div className="flex flex-col items-center gap-6 animate-in fade-in zoom-in duration-500">
                          <div className="relative">
                            <div className="w-16 h-16 border-4 border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
                            <Search className="absolute inset-0 m-auto w-6 h-6 text-orange-500 animate-pulse" />
                          </div>
                          <div className="space-y-2">
                            <p className="text-sm font-bold uppercase tracking-widest text-white">Procurando...</p>
                            <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest leading-relaxed">
                              Buscando alguém incrível para você conversar agora mesmo.
                            </p>
                          </div>
                          <button 
                            onClick={handleHangUp}
                            className="px-6 py-2.5 bg-white/5 hover:bg-red-500/20 hover:text-red-500 text-zinc-400 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all border border-white/5 flex items-center gap-2"
                          >
                            <X className="w-3 h-3" />
                            Cancelar Busca
                          </button>
                        </div>
                      ) : (
                        <div className="opacity-20 flex flex-col items-center">
                          <MessageSquare className="w-12 h-12 mb-4" />
                          <p className="text-xs font-mono uppercase tracking-widest">Nenhuma mensagem ainda</p>
                          <p className="text-[10px] mt-2 italic">As mensagens são privadas e seguras.</p>
                        </div>
                      )}
                    </div>
                  )}
                  {messages.map((msg, idx) => (
                    <div 
                      key={idx} 
                      className={cn(
                        "flex flex-col max-w-[85%]",
                        msg.sender === 'system' ? "mx-auto items-center w-full" :
                        msg.sender === 'me' ? "ml-auto items-end" : "mr-auto items-start"
                      )}
                    >
                      {msg.sender === 'system' ? (
                        <div className="bg-white/5 px-4 py-2 rounded-full text-[10px] font-mono uppercase tracking-widest text-zinc-500 border border-white/5 text-center my-2">
                          {msg.text}
                        </div>
                      ) : (
                        <>
                          <div className={cn(
                            "rounded-2xl text-sm leading-relaxed shadow-xl overflow-hidden transition-all hover:scale-[1.02] border",
                            msg.sender === 'me' 
                              ? "bg-gradient-to-br from-orange-500 to-orange-600 text-white rounded-tr-none border-orange-400/20" 
                              : "bg-zinc-900 text-zinc-200 rounded-tl-none border-white/5",
                            (msg.type === 'image' || msg.type === 'video') ? "p-1.5" : "px-5 py-3"
                          )}>
                            {msg.type === 'image' ? (
                              <img 
                                src={msg.url} 
                                alt="Chat" 
                                className="max-w-full max-h-[300px] rounded-xl object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                onClick={() => window.open(msg.url, '_blank')}
                                referrerPolicy="no-referrer"
                              />
                            ) : msg.type === 'video' ? (
                              <video 
                                src={msg.url} 
                                controls 
                                className="max-w-full max-h-[300px] rounded-xl"
                              />
                            ) : (msg as any).audio ? (
                              <div className="flex items-center gap-3 min-w-[120px]">
                                <button 
                                  onClick={() => {
                                    const audio = new Audio((msg as any).audio);
                                    audio.play();
                                  }}
                                  className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors"
                                >
                                  <Play className="w-4 h-4" />
                                </button>
                                <div className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
                                  <div className="h-full bg-white w-1/2 animate-pulse" />
                                </div>
                                <span className="text-[10px] font-mono">Audio</span>
                              </div>
                            ) : msg.text}
                          </div>
                          <span className="text-[9px] font-mono uppercase tracking-tighter mt-1 opacity-30 px-1">
                            {msg.sender === 'me' ? 'Você' : 'Parceiro'}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat Input */}
                <div className="p-4 lg:p-6 bg-transparent relative">
                  {/* Media Menu */}
                  <AnimatePresence>
                    {showMediaMenu && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute bottom-24 left-6 bg-zinc-900/90 backdrop-blur-xl border border-white/10 rounded-3xl p-3 shadow-2xl z-50 flex flex-col gap-2 min-w-[160px]"
                      >
                        <button 
                          onClick={() => {
                            fileInputRef.current?.setAttribute('accept', 'image/*');
                            fileInputRef.current?.setAttribute('capture', 'user');
                            fileInputRef.current?.click();
                            setShowMediaMenu(false);
                          }}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-white/10 rounded-2xl transition-colors text-left group"
                        >
                          <div className="w-8 h-8 bg-purple-500/20 rounded-lg flex items-center justify-center group-hover:bg-purple-500 transition-colors">
                            <Camera className="w-4 h-4 text-purple-500 group-hover:text-white" />
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-widest">Tirar Foto</span>
                        </button>
                        <button 
                          onClick={() => {
                            fileInputRef.current?.setAttribute('accept', 'image/*');
                            fileInputRef.current?.removeAttribute('capture');
                            fileInputRef.current?.click();
                            setShowMediaMenu(false);
                          }}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-white/10 rounded-2xl transition-colors text-left group"
                        >
                          <div className="w-8 h-8 bg-orange-500/20 rounded-lg flex items-center justify-center group-hover:bg-orange-500 transition-colors">
                            <ImageIcon className="w-4 h-4 text-orange-500 group-hover:text-white" />
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-widest">Galeria</span>
                        </button>
                        <button 
                          onClick={() => {
                            fileInputRef.current?.setAttribute('accept', 'video/*');
                            fileInputRef.current?.click();
                            setShowMediaMenu(false);
                          }}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-white/10 rounded-2xl transition-colors text-left group"
                        >
                          <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center group-hover:bg-blue-500 transition-colors">
                            <Video className="w-4 h-4 text-blue-500 group-hover:text-white" />
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-widest">Enviar Vídeo</span>
                        </button>
                        <button 
                          onClick={() => {
                            startAudioRecording();
                            setShowMediaMenu(false);
                          }}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-white/10 rounded-2xl transition-colors text-left group"
                        >
                          <div className="w-8 h-8 bg-green-500/20 rounded-lg flex items-center justify-center group-hover:bg-green-500 transition-colors">
                            <MicIcon className="w-4 h-4 text-green-500 group-hover:text-white" />
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-widest">Gravar Áudio</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="bg-zinc-900/80 backdrop-blur-md border border-white/10 rounded-[2rem] p-2 shadow-2xl">
                    <form 
                      onSubmit={sendMessage}
                      className="flex items-center gap-2"
                    >
                      <button 
                        type="button"
                        onClick={() => setShowMediaMenu(!showMediaMenu)}
                        className={cn(
                          "w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-90 shadow-lg",
                          showMediaMenu ? "bg-orange-500 text-white" : "bg-white/5 text-zinc-400 hover:bg-white/10"
                        )}
                      >
                        <Plus className={cn("w-6 h-6 transition-transform duration-300", showMediaMenu && "rotate-45")} />
                      </button>
                      
                      <div className="flex-1 relative flex items-center">
                        <input 
                          type="text" 
                          value={inputText}
                          onChange={(e) => setInputText(e.target.value)}
                          placeholder={isRecordingAudio ? "Gravando áudio..." : "Digite sua mensagem..."}
                          className="w-full bg-white/5 border border-white/5 rounded-full px-6 py-3.5 text-xs focus:outline-none focus:border-orange-500/30 transition-all placeholder:text-zinc-600"
                        />
                        {isRecordingAudio && (
                          <div className="absolute right-4 flex items-center gap-2">
                            <div className="w-2 h-2 bg-red-500 rounded-full animate-ping" />
                            <span className="text-[8px] font-black text-red-500 uppercase tracking-widest">Gravando</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {isRecordingAudio ? (
                          <button 
                            type="button"
                            onClick={stopAudioRecording}
                            className="w-12 h-12 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center transition-all active:scale-90 shadow-lg shadow-red-500/20"
                          >
                            <MicIcon className="w-5 h-5" />
                          </button>
                        ) : (
                          <button 
                            type="submit"
                            disabled={!inputText.trim()}
                            className={cn(
                              "px-4 h-12 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg",
                              inputText.trim() ? "bg-blue-600 shadow-blue-600/40 w-auto" : "bg-zinc-800 text-zinc-500 w-12",
                              !inputText.trim() && "opacity-50 cursor-not-allowed"
                            )}
                          >
                            {inputText.trim() && <span className="text-[10px] font-black uppercase tracking-widest text-white">Enviar</span>}
                            <Send className={cn("w-5 h-5", inputText.trim() ? "text-white" : "text-zinc-500")} />
                          </button>
                        )}
                      </div>
                    </form>
                  </div>
                  
                  {/* Chat Status Bar */}
                  <div className="mt-4 flex items-center justify-center gap-6 opacity-30">
                    <div className="flex items-center gap-1.5">
                      <div className="w-1 h-1 bg-green-500 rounded-full" />
                      <span className="text-[8px] font-mono uppercase tracking-widest">Criptografado</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-1 h-1 bg-orange-500 rounded-full" />
                      <span className="text-[8px] font-mono uppercase tracking-widest">Maranhão Chat</span>
                    </div>
                  </div>

                  <input 
                    type="file" 
                    ref={fileInputRef}
                    onChange={handleMediaUpload}
                    className="hidden"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Admin Panel Area */}
        {activeTab === 'admin' && currentUser?.email === 'andreyluisluis732@gmail.com' && (
          <div className="flex-1 flex flex-col bg-[#050505] p-4 md:p-8 overflow-y-auto">
            <div className="max-w-6xl mx-auto w-full space-y-8">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-red-500 rounded-2xl flex items-center justify-center shadow-xl shadow-red-500/20">
                    <Shield className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-3xl font-black uppercase tracking-tighter italic">Painel de Controle</h2>
                    <p className="text-zinc-500 text-xs font-mono uppercase tracking-widest">Acesso restrito: Andrey Luis</p>
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-zinc-900/50 border border-white/5 p-6 rounded-3xl">
                  <div className="flex items-center gap-3 mb-4">
                    <Users className="w-4 h-4 text-orange-500" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Usuários Online</span>
                  </div>
                  <p className="text-4xl font-black italic">{onlineUsers.length}</p>
                </div>
                <div className="bg-zinc-900/50 border border-white/5 p-6 rounded-3xl">
                  <div className="flex items-center gap-3 mb-4">
                    <BarChart2 className="w-4 h-4 text-green-500" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Status do Sistema</span>
                  </div>
                  <p className="text-xl font-bold text-green-500 uppercase tracking-tighter">Operacional</p>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Photo Wall Sidebar (Right) - REMOVED in favor of Tab */}

        {/* Effects Selection Modal */}
        <AnimatePresence>
          {showEffectsModal && pendingPhoto && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-[120] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-[#0f0f0f] w-full max-w-md rounded-3xl border border-white/10 overflow-hidden flex flex-col max-h-[85vh] shadow-2xl"
              >
                <div className="p-6 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-blue-500/10 to-transparent">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-500 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                      <Sparkles className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-widest">Efeitos de Foto</h3>
                      <p className="text-[10px] text-zinc-500 uppercase tracking-tighter">Escolha um estilo para sua foto</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      setShowEffectsModal(false);
                      setPendingPhoto(null);
                      setSelectedEffect('none');
                    }}
                    className="p-2 hover:bg-white/5 rounded-full transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 flex flex-col gap-6 overflow-y-auto">
                  <div className="aspect-square w-full rounded-2xl overflow-hidden border border-white/10 bg-zinc-900 shadow-inner">
                    <img 
                      src={pendingPhoto} 
                      alt="Preview" 
                      className="w-full h-full object-cover transition-all duration-300"
                      style={{ filter: PHOTO_EFFECTS.find(e => e.id === selectedEffect)?.filter || 'none' }}
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-3">
                    {PHOTO_EFFECTS.map((effect) => (
                      <button
                        key={effect.id}
                        onClick={() => setSelectedEffect(effect.id)}
                        className={cn(
                          "flex flex-col items-center gap-2 group transition-all",
                          selectedEffect === effect.id ? "scale-105" : "opacity-60 hover:opacity-100"
                        )}
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-xl overflow-hidden border-2 transition-all",
                          selectedEffect === effect.id ? "border-blue-500 shadow-lg shadow-blue-500/20" : "border-transparent"
                        )}>
                          <img 
                            src={pendingPhoto} 
                            alt={effect.name} 
                            className="w-full h-full object-cover"
                            style={{ filter: effect.filter }}
                          />
                        </div>
                        <span className={cn(
                          "text-[8px] font-bold uppercase tracking-widest",
                          selectedEffect === effect.id ? "text-blue-500" : "text-zinc-500"
                        )}>
                          {effect.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-6 border-t border-white/10 bg-zinc-900/50">
                  <button 
                    onClick={confirmEffects}
                    className="w-full py-4 bg-blue-500 hover:bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest transition-all active:scale-95 shadow-xl shadow-blue-500/20"
                  >
                    CONTINUAR
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Profile Modal */}
        <AnimatePresence>
          {viewProfileId && profileData && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl"
            >
              <motion.div 
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="w-full max-w-lg bg-zinc-900 rounded-[2.5rem] border border-white/10 overflow-hidden shadow-2xl"
              >
                <div className="relative h-32 bg-gradient-to-r from-orange-500 to-orange-600">
                  <button 
                    onClick={() => setViewProfileId(null)}
                    className="absolute top-6 right-6 w-10 h-10 bg-black/20 hover:bg-black/40 rounded-full flex items-center justify-center text-white transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="px-8 pb-8 -mt-16 relative">
                  <div className="relative inline-block group">
                    <div className="w-32 h-32 rounded-3xl bg-zinc-900 border-4 border-zinc-900 overflow-hidden shadow-2xl">
                      {profileData.photoURL ? (
                        <img src={profileData.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-zinc-800">
                          <User className="w-12 h-12 text-zinc-600" />
                        </div>
                      )}
                    </div>
                    {isEditingProfile && (
                      <label className="absolute inset-0 bg-black/60 flex items-center justify-center rounded-3xl cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity">
                        <Camera className="w-8 h-8 text-white" />
                        <input type="file" accept="image/*" className="hidden" onChange={handleProfilePhotoUpload} />
                      </label>
                    )}
                  </div>

                  <div className="mt-6 space-y-6">
                    {isEditingProfile ? (
                      <form onSubmit={handleUpdateProfile} className="space-y-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Nome de Exibição</label>
                          <input 
                            type="text" 
                            value={profileData.displayName} 
                            onChange={(e) => setProfileData({...profileData, displayName: e.target.value})}
                            className="w-full bg-zinc-800 border border-white/5 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500/50 transition-colors"
                            placeholder="Seu nome"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Bio</label>
                          <textarea 
                            value={profileData.bio || ''} 
                            onChange={(e) => setProfileData({...profileData, bio: e.target.value})}
                            className="w-full bg-zinc-800 border border-white/5 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500/50 transition-colors h-24 resize-none"
                            placeholder="Conte um pouco sobre você..."
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Localização</label>
                          <input 
                            type="text" 
                            value={profileData.location || ''} 
                            onChange={(e) => setProfileData({...profileData, location: e.target.value})}
                            className="w-full bg-zinc-800 border border-white/5 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500/50 transition-colors"
                            placeholder="Onde você está?"
                          />
                        </div>
                        <div className="flex gap-3 pt-2">
                          <button 
                            type="submit"
                            className="flex-1 py-3 bg-orange-500 hover:bg-orange-600 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-orange-500/20"
                          >
                            Salvar Alterações
                          </button>
                          <button 
                            type="button"
                            onClick={() => setIsEditingProfile(false)}
                            className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-xs font-bold uppercase tracking-widest transition-all"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-6">
                        <div>
                          <h2 className="text-2xl font-black uppercase tracking-tighter italic">{profileData.displayName}</h2>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">{profileData.location || 'Maranhão'}</span>
                          </div>
                        </div>

                        {profileData.bio && (
                          <div className="bg-zinc-800/50 rounded-2xl p-4 border border-white/5">
                            <p className="text-sm text-zinc-300 leading-relaxed italic">"{profileData.bio}"</p>
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-4">
                          <div className="bg-zinc-800/30 rounded-2xl p-4 text-center border border-white/5">
                            <p className="text-lg font-black italic">{sharedPhotos.filter(p => p.userId === viewProfileId).length}</p>
                            <p className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest">Posts</p>
                          </div>
                          <div className="bg-zinc-800/30 rounded-2xl p-4 text-center border border-white/5">
                            <p className="text-lg font-black italic">{messages.filter(m => m.sender === viewProfileId).length}</p>
                            <p className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest">Mensagens</p>
                          </div>
                          <div className="bg-zinc-800/30 rounded-2xl p-4 text-center border border-white/5">
                            <p className="text-lg font-black italic">100%</p>
                            <p className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest">Maranhense</p>
                          </div>
                        </div>

                        {currentUser?.uid === viewProfileId && (
                          <button 
                            onClick={() => setIsEditingProfile(true)}
                            className="w-full py-4 bg-zinc-800 hover:bg-zinc-700 rounded-2xl text-xs font-black uppercase tracking-widest transition-all border border-white/10 flex items-center justify-center gap-2"
                          >
                            <Edit2 className="w-4 h-4" />
                            Editar Perfil
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Music & Details Selection Modal */}
        <AnimatePresence>
          {showMusicModal && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-[110] bg-black/95 backdrop-blur-xl flex items-center justify-center p-4"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-[#0f0f0f] w-full max-w-2xl rounded-[2.5rem] border border-white/10 overflow-hidden flex flex-col md:flex-row shadow-2xl"
              >
                <div className="w-full md:w-1/2 aspect-square md:aspect-auto relative bg-black">
                  {pendingPhoto && (
                    <img 
                      src={pendingPhoto} 
                      alt="Preview" 
                      className="w-full h-full object-cover"
                      style={{ filter: PHOTO_EFFECTS.find(e => e.id === selectedEffect)?.filter || 'none' }}
                    />
                  )}
                </div>

                <div className="w-full md:w-1/2 p-8 flex flex-col max-h-[80vh] overflow-y-auto">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-black uppercase tracking-tighter italic">Finalizar Post</h3>
                    <button 
                      onClick={() => {
                        setShowMusicModal(false);
                        setPendingPhoto(null);
                        setSelectedMusic(null);
                      }} 
                      className="w-8 h-8 bg-zinc-800 rounded-full flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Legenda</label>
                      <textarea 
                        value={photoDescription}
                        onChange={(e) => setPhotoDescription(e.target.value)}
                        placeholder="Escreva algo sobre esta foto..."
                        className="w-full bg-zinc-900 border border-white/5 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500/50 transition-colors h-24 resize-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Música</label>
                      <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                        <input 
                          type="text" 
                          placeholder="Pesquisar música..."
                          className="w-full bg-zinc-900 border border-white/5 rounded-xl pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-orange-500/50"
                          value={musicSearchQuery}
                          onChange={(e) => setMusicSearchQuery(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && searchMusic(musicSearchQuery)}
                        />
                      </div>

                      <div className="max-h-40 overflow-y-auto space-y-2 mt-2 scrollbar-none">
                        {musicSearchResults.map((track) => (
                          <button
                            key={track.id}
                            onClick={() => setSelectedMusic(track)}
                            className={cn(
                              "w-full p-2 rounded-xl flex items-center gap-3 transition-all",
                              selectedMusic?.id === track.id ? "bg-orange-500/20 border border-orange-500/50" : "bg-zinc-800/50 border border-white/5"
                            )}
                          >
                            <img src={track.artworkUrl} alt={track.title} className="w-8 h-8 rounded" />
                            <div className="flex-1 text-left">
                              <p className="text-[10px] font-bold uppercase tracking-widest truncate">{track.title}</p>
                              <p className="text-[8px] text-zinc-500 uppercase tracking-tighter truncate">{track.artist}</p>
                            </div>
                            {selectedMusic?.id === track.id && <Sparkles className="w-3 h-3 text-orange-500" />}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button 
                      onClick={confirmPhotoUpload}
                      disabled={isUploading}
                      className="w-full py-4 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-xl shadow-orange-500/20"
                    >
                      {isUploading ? 'POSTANDO...' : 'PUBLICAR AGORA'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Comments Overlay */}
        <AnimatePresence>
          {selectedPhotoId && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-[#0f0f0f] w-full max-w-lg rounded-3xl border border-white/10 overflow-hidden flex flex-col max-h-[80vh]"
              >
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-orange-500" />
                    <span className="text-sm font-bold uppercase tracking-widest">Comentários</span>
                  </div>
                  <button 
                    onClick={() => setSelectedPhotoId(null)}
                    className="p-2 hover:bg-white/5 rounded-full"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-white/10">
                  {photoComments.map((comment) => (
                    <div key={comment.id} className="flex gap-3">
                      <div className="w-8 h-8 rounded-xl bg-zinc-800 border border-white/10 overflow-hidden shrink-0">
                        {(comment as any).userPhoto ? (
                          <img src={(comment as any).userPhoto} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <User className="w-full h-full p-2 text-zinc-600" />
                        )}
                      </div>
                      <div className="flex-1 flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">
                            {comment.userName}
                          </span>
                          <span className="text-[8px] font-mono text-zinc-500">
                            {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-300 bg-white/5 p-3 rounded-2xl rounded-tl-none">
                          {comment.text}
                        </p>
                      </div>
                    </div>
                  ))}
                  {photoComments.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-10 opacity-20">
                      <MessageSquare className="w-10 h-10 mb-2" />
                      <p className="text-xs font-mono uppercase tracking-widest">Nenhum comentário ainda</p>
                    </div>
                  )}
                </div>

                <form 
                  onSubmit={handlePostComment}
                  className="p-4 border-t border-white/10 bg-black/20"
                >
                  {currentUser ? (
                    <div className="relative flex items-center">
                      <input 
                        type="text"
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        placeholder="Escreva um comentário..."
                        className="w-full bg-zinc-900 border border-white/10 rounded-full py-3 pl-6 pr-14 text-sm focus:outline-none focus:border-orange-500/50 transition-all"
                      />
                      <button 
                        type="submit"
                        disabled={!newCommentText.trim()}
                        className="absolute right-2 w-10 h-10 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 disabled:bg-zinc-700 rounded-full flex items-center justify-center transition-all active:scale-90"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={() => setShowLoginModal(true)}
                      className="w-full py-3 bg-orange-500 hover:bg-orange-600 rounded-full font-bold text-sm transition-all"
                    >
                      FAÇA LOGIN PARA COMENTAR
                    </button>
                  )}
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Hidden Audio Player */}
      {playingPhotoId && (
        <audio 
          autoPlay 
          loop
          src={sharedPhotos.find(p => p.id === playingPhotoId)?.music?.previewUrl}
          onEnded={() => setPlayingPhotoId(null)}
        />
      )}

      {/* Footer / Status */}
      <footer className="h-10 border-t border-white/5 bg-black flex items-center justify-center px-6 shrink-0">
        <div className="flex items-center gap-4 text-[10px] font-mono uppercase tracking-widest opacity-30">
          <span>v1.1.0</span>
          <span>•</span>
          <span>Conexão P2P Segura</span>
          <span>•</span>
          <span>Feito para o Maranhão ❤️</span>
        </div>
      </footer>

      {/* Login Modal */}
      <AnimatePresence>
        {showLoginModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLoginModal(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-zinc-900 border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl"
            >
              <div className="p-8">
                <div className="flex flex-col items-center gap-4 mb-8">
                  <div className="w-16 h-16 bg-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-orange-500/20">
                    <MapPin className="w-8 h-8 text-white" />
                  </div>
                  <div className="text-center">
                    <h2 className="text-2xl font-black uppercase tracking-tighter italic text-white">Maranhão Chat</h2>
                    <p className="text-zinc-500 text-[10px] font-mono uppercase tracking-widest mt-1">
                      {isSignUp ? 'Crie sua conta maranhense' : 'Bem-vindo de volta'}
                    </p>
                  </div>
                </div>

                <form onSubmit={isSignUp ? handleEmailSignUp : handleEmailLogin} className="space-y-4">
                  {isSignUp && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 ml-1">Nome</label>
                      <div className="relative">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                        <input 
                          type="text"
                          value={loginName}
                          onChange={(e) => setLoginName(e.target.value)}
                          placeholder="Seu nome"
                          className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-white focus:outline-none focus:border-orange-500 transition-colors"
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 ml-1">E-mail</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                      <input 
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="seu@email.com"
                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-white focus:outline-none focus:border-orange-500 transition-colors"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 ml-1">Senha</label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                      <input 
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-white focus:outline-none focus:border-orange-500 transition-colors"
                        required
                      />
                    </div>
                  </div>

                  <button 
                    type="submit"
                    disabled={authLoading}
                    className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold uppercase tracking-widest py-4 rounded-xl transition-all shadow-lg shadow-orange-500/20 mt-4"
                  >
                    {authLoading ? 'Processando...' : (isSignUp ? 'Criar Conta' : 'Entrar')}
                  </button>
                </form>

                <div className="mt-8 flex flex-col gap-4">
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/10"></div></div>
                    <div className="relative flex justify-center text-[10px] uppercase tracking-widest font-bold"><span className="bg-zinc-900 px-2 text-zinc-500">Ou continue com</span></div>
                  </div>

                  <button 
                    onClick={handleLogin}
                    className="w-full bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold uppercase tracking-widest py-3 rounded-xl transition-all flex items-center justify-center gap-3"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    Google
                  </button>

                  <button 
                    onClick={() => setIsSignUp(!isSignUp)}
                    className="text-[10px] font-bold uppercase tracking-widest text-orange-500 hover:underline text-center mt-2"
                  >
                    {isSignUp ? 'Já tem uma conta? Entre aqui' : 'Não tem conta? Crie uma agora'}
                  </button>
                </div>
              </div>
              
              <button 
                onClick={() => setShowLoginModal(false)}
                className="absolute top-4 right-4 p-2 text-zinc-500 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
