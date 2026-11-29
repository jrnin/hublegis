import { useParams, useLocation, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import React, { useState, useEffect, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Loader2, Calendar, MapPin, User, FileText, Clock, Check, X, MessageSquare, Download, UserCheck, RefreshCw, Vote, ThumbsUp, ThumbsDown, AlertCircle, Activity, Eye } from "lucide-react";
import logoPath from '@assets/urania-crest-transparent.png';

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatEventDateSafe } from "@/lib/dateUtils";
import ActivityDocumentLinker from "@/components/events/ActivityDocumentLinker";
import EventActivityDocumentManager from "@/components/events/EventActivityDocumentManager";
import EventActivityManager from "@/components/events/EventActivityManager";
import { EventDocumentManager } from "@/components/events/EventDocumentManager";
import { AdminVotingSection } from "@/components/events/AdminVotingSection";
import EventCommentsWithMentions from "@/components/events/EventCommentsWithMentions";
import { EventTimeline } from "@/components/events/EventTimeline";
import { addTimelineEntry, timelineActions } from "@/lib/timeline";
import { EventImageGallery } from "@/components/events/EventImageGallery";

const VoteOption = ({ value, label, selected, onClick }: 
  { value: string, label: string, selected: boolean, onClick: () => void }) => {
  
  const colorMap = {
    'Favorável': 'bg-green-100 border-green-500 text-green-700',
    'Contrário': 'bg-red-100 border-red-500 text-red-700',
    'Abstenção': 'bg-yellow-100 border-yellow-500 text-yellow-700',
  };
  
  const color = colorMap[value as keyof typeof colorMap] || 'bg-gray-100 border-gray-500 text-gray-700';
  
  return (
    <button
      type="button"
      className={`border-2 rounded-md p-3 flex items-center justify-center gap-2 min-w-[120px] transition-all ${color} ${selected ? 'ring-2 ring-offset-2' : ''}`}
      onClick={onClick}
    >
      {selected && <Check size={16} />}
      {label}
    </button>
  );
};

export default function EventDetails() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { user, isAuthenticated } = useAuth();
  const eventId = Number(id);
  
  const [voteValue, setVoteValue] = useState<string>("");
  const [voteComment, setVoteComment] = useState<string>("");
  const [attendanceStatus, setAttendanceStatus] = useState<string>("Presente");
  const [isManagingAttendance, setIsManagingAttendance] = useState<boolean>(false);
  const [councilors, setCouncilors] = useState<any[]>([]);
  const [loadingCouncilors, setLoadingCouncilors] = useState<boolean>(false);
  const [attendanceNotes, setAttendanceNotes] = useState<string>("");
  const [isVoteDialogOpen, setIsVoteDialogOpen] = useState<boolean>(false);
  const [isAttendanceDialogOpen, setIsAttendanceDialogOpen] = useState<boolean>(false);
  const [currentDocumentId, setCurrentDocumentId] = useState<number | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [localAttendance, setLocalAttendance] = useState<any[]>([]);
  
  // Função para rastrear ações do usuário na timeline
  const trackUserAction = async (action: any) => {
    if (isAuthenticated && user) {
      try {
        await addTimelineEntry(eventId, action);
      } catch (error) {
        console.error('Erro ao rastrear ação:', error);
      }
    }
  };
  
  // Fetch event details
  const { data: eventDetails, isLoading, isError } = useQuery({
    queryKey: [`/api/events/${eventId}/details`],
    queryFn: async () => {
      console.log(`Fetching event details for ID: ${eventId}`);
      return await apiRequest<any>(`/api/events/${eventId}/details`);
    },
    enabled: !!eventId
  });
  
  // Fetch user votes
  const { data: userVotes, refetch: refetchUserVotes } = useQuery({
    queryKey: [`/api/events/${eventId}/document-votes`],
    queryFn: async () => {
      if (!eventDetails) return [];
      
      // Get document IDs from event directly
      const documents = eventDetails.documents || [];
      const documentIds = documents.map((doc: any) => doc.id).filter((id: number) => !!id);
      
      console.log(`Found ${documentIds.length} documents for voting in event ${eventId}`);
      
      if (!documentIds?.length) return [];
      
      const promises = documentIds.map((docId: number) => 
        apiRequest<any>(`/api/documents/${docId}/my-vote`)
          .catch((err) => {
            console.error(`Error fetching vote for document ${docId}:`, err);
            return null;
          })
      );
      
      const results = await Promise.all(promises);
      return results.filter(Boolean);
    },
    enabled: !!eventDetails && isAuthenticated
  });
  
  // Fetch activities that require approval
  const [selectedActivityId, setSelectedActivityId] = useState<number | null>(null);
  const [isApprovalDialogOpen, setIsApprovalDialogOpen] = useState<boolean>(false);
  const [approvalComment, setApprovalComment] = useState<string>("");
  const [selectedActivity, setSelectedActivity] = useState<any>(null);
  const filePreviewRef = useRef<HTMLIFrameElement>(null);
  const [activityVote, setActivityVote] = useState<boolean | null>(null);
  
  // Estado local para estatísticas de votação (otimização)
  const [localVotingStats, setLocalVotingStats] = useState<{[key: string]: any}>({});
  
  // Query para buscar os votos de uma atividade
  const { data: activityVotesData, isLoading: loadingActivityVotes, refetch: refetchActivityVotes } = useQuery({
    queryKey: ["/api/activities", selectedActivityId, "votes", eventId],
    queryFn: async () => {
      if (!selectedActivityId) return null;
      return await apiRequest<any>(`/api/activities/${selectedActivityId}/votes?eventId=${eventId}`);
    },
    enabled: !!selectedActivityId
  });

  // Auto-load councilors when dialog opens and user is admin
  useEffect(() => {
    if (isApprovalDialogOpen && user?.role === 'admin' && councilors.length === 0) {
      const loadCouncilors = async () => {
        try {
          console.log('Loading councilors for admin voting...');
          const response = await apiRequest<any[]>('/api/councilors');
          console.log('Councilors loaded:', response);
          setCouncilors(response || []);
        } catch (error) {
          console.error('Error fetching councilors:', error);
        }
      };
      loadCouncilors();
    }
  }, [isApprovalDialogOpen, user?.role, councilors.length]);
  
  // Mutation para votar em uma atividade
  const activityVoteMutation = useMutation({
    mutationFn: async ({ activityId, vote }: { activityId: number, vote: boolean }) => {
      return await apiRequest(
        "POST",
        `/api/activities/${activityId}/votes`,
        { vote, eventId }
      );
    },
    onMutate: async ({ activityId, vote }) => {
      // Optimistic update - update local voting stats immediately
      const statsKey = `${activityId}-${eventId}`;
      
      // Get current stats from cache or create new ones
      const currentStats = queryClient.getQueryData(["/api/activities", activityId, "votes/stats", eventId]) || {
        totalVotes: 0,
        approveCount: 0,
        rejectCount: 0,
        approvePercentage: 0,
        rejectPercentage: 0
      };
      
      // Calculate new stats
      const newStats = {
        ...currentStats,
        totalVotes: currentStats.totalVotes + 1,
        approveCount: vote ? currentStats.approveCount + 1 : currentStats.approveCount,
        rejectCount: !vote ? currentStats.rejectCount + 1 : currentStats.rejectCount
      };
      
      // Recalculate percentages
      newStats.approvePercentage = Math.round((newStats.approveCount / newStats.totalVotes) * 100);
      newStats.rejectPercentage = Math.round((newStats.rejectCount / newStats.totalVotes) * 100);
      
      // Update local state
      setLocalVotingStats(prev => ({
        ...prev,
        [statsKey]: newStats
      }));
      
      return { statsKey, previousStats: currentStats };
    },
    onSuccess: (_, { activityId, vote }) => {
      // Registrar ação na timeline
      const activity = eventDetails?.activities?.find((a: any) => a.id === activityId);
      if (activity) {
        const voteType = vote ? 'favorável' : 'contrário';
        addTimelineEntry(eventId, timelineActions.castVote(activityId, `${activity.activityType} ${activity.activityNumber}`, voteType));
      }
      
      toast({
        title: "Voto registrado",
        description: "Seu voto foi registrado com sucesso."
      });
      
      // Invalidar todas as consultas relacionadas para garantir dados atualizados
      queryClient.invalidateQueries({ queryKey: ["/api/activities", activityId, "votes/stats", eventId] });
      queryClient.invalidateQueries({ queryKey: ["/api/activities", selectedActivityId, "votes", eventId] });
      
      // Clear local stats after server sync
      setTimeout(() => {
        setLocalVotingStats(prev => {
          const newStats = { ...prev };
          delete newStats[`${activityId}-${eventId}`];
          return newStats;
        });
      }, 500);
    },
    onError: (error, { activityId }, context) => {
      console.error("Erro ao registrar voto:", error);
      
      // Revert optimistic update
      if (context?.statsKey) {
        setLocalVotingStats(prev => {
          const newStats = { ...prev };
          delete newStats[context.statsKey];
          return newStats;
        });
      }
      
      toast({
        title: "Erro",
        description: "Não foi possível registrar seu voto.",
        variant: "destructive"
      });
    }
  });
  
  // Mutation para remover/cancelar voto
  const removeVoteMutation = useMutation({
    mutationFn: async ({ activityId }: { activityId: number }) => {
      return await apiRequest(
        "DELETE",
        `/api/activities/${activityId}/votes`,
        { eventId }
      );
    },
    onMutate: async ({ activityId }) => {
      // Optimistic update - decrease vote count immediately
      const statsKey = `${activityId}-${eventId}`;
      
      // Get current vote to determine if it was approve or reject
      const currentVote = userVotes?.[activityId];
      
      if (currentVote !== undefined) {
        // Get current stats from cache
        const currentStats = queryClient.getQueryData(["/api/activities", activityId, "votes/stats", eventId]) || {
          totalVotes: 0,
          approveCount: 0,
          rejectCount: 0,
          approvePercentage: 0,
          rejectPercentage: 0
        };
        
        // Calculate new stats after removing vote
        const newStats = {
          ...currentStats,
          totalVotes: Math.max(0, currentStats.totalVotes - 1),
          approveCount: currentVote ? Math.max(0, currentStats.approveCount - 1) : currentStats.approveCount,
          rejectCount: !currentVote ? Math.max(0, currentStats.rejectCount - 1) : currentStats.rejectCount
        };
        
        // Recalculate percentages
        if (newStats.totalVotes > 0) {
          newStats.approvePercentage = Math.round((newStats.approveCount / newStats.totalVotes) * 100);
          newStats.rejectPercentage = Math.round((newStats.rejectCount / newStats.totalVotes) * 100);
        } else {
          newStats.approvePercentage = 0;
          newStats.rejectPercentage = 0;
        }
        
        // Update local state
        setLocalVotingStats(prev => ({
          ...prev,
          [statsKey]: newStats
        }));
        
        // Clear the user's vote locally
        setActivityVote(null);
        
        return { statsKey, previousStats: currentStats, previousVote: currentVote };
      }
    },
    onSuccess: (_, { activityId }) => {
      // Remove from user votes
      setUserVotes(prev => {
        const newVotes = { ...prev };
        delete newVotes[activityId];
        return newVotes;
      });
      
      // Registrar ação na timeline
      const activity = eventDetails?.activities?.find((a: any) => a.id === activityId);
      if (activity) {
        addTimelineEntry(eventId, timelineActions.cancelVote(activityId, `${activity.activityType} ${activity.activityNumber}`));
      }
      
      toast({
        title: "Voto removido",
        description: "Seu voto foi removido com sucesso."
      });
      
      // Invalidar todas as consultas relacionadas
      queryClient.invalidateQueries({ queryKey: ["/api/activities", activityId, "votes/stats", eventId] });
      queryClient.invalidateQueries({ queryKey: ["/api/activities", selectedActivityId, "votes", eventId] });
      queryClient.invalidateQueries({ queryKey: ["/api/activities", activityId, "my-vote", eventId] });
      
      // Clear local stats after server sync
      setTimeout(() => {
        setLocalVotingStats(prev => {
          const newStats = { ...prev };
          delete newStats[`${activityId}-${eventId}`];
          return newStats;
        });
      }, 500);
    },
    onError: (error, { activityId }, context) => {
      console.error("Erro ao remover voto:", error);
      
      // Revert optimistic update
      if (context?.statsKey) {
        setLocalVotingStats(prev => {
          const newStats = { ...prev };
          delete newStats[context.statsKey];
          return newStats;
        });
        
        // Restore previous vote state
        if (context.previousVote !== undefined) {
          setActivityVote(context.previousVote);
        }
      }
      
      toast({
        title: "Erro",
        description: "Não foi possível remover seu voto.",
        variant: "destructive"
      });
    }
  });
  
  // Mutation for approving activity
  const approveActivityMutation = useMutation({
    mutationFn: async ({ activityId, approved, comment }: { activityId: number, approved: boolean, comment?: string }) => {
      return await apiRequest(
        "POST",
        `/api/activities/${activityId}/approve`,
        { approved, comment }
      );
    },
    onSuccess: () => {
      // Invalidate the activities query to refresh the data
      queryClient.invalidateQueries({ queryKey: [`/api/events/${eventId}/details`] });
      queryClient.invalidateQueries({ queryKey: [`/api/events/${eventId}/approval-activities`] });
      setIsApprovalDialogOpen(false);
      toast({
        title: "Atividade atualizada",
        description: "O status de aprovação da atividade foi atualizado com sucesso."
      });
    },
    onError: (error) => {
      console.error("Error approving activity:", error);
      toast({
        title: "Erro",
        description: "Ocorreu um erro ao atualizar o status de aprovação da atividade.",
        variant: "destructive"
      });
    }
  });
  
  const { data: activitiesRequiringApproval, isLoading: loadingApprovalActivities } = useQuery({
    queryKey: [`/api/events/${eventId}/approval-activities`],
    queryFn: async () => {
      if (!eventDetails) return [];
      
      // Get activities that require approval
      const activities = eventDetails.activities || [];
      console.log("Activities in event:", activities);
      
      // Use correct property names from the database
      return activities.filter((activity: any) => {
        console.log("Activity:", activity);
        // Filtrar atividades que precisam de aprovação e não foram processadas ainda (approved === null ou approved === false)
        return activity.needsApproval === true && (activity.approved === null || activity.approved === false);
      });
    },
    enabled: !!eventId && !!eventDetails
  });
  
  // Fetch councilors when managing attendance
  useEffect(() => {
    const fetchCouncilors = async () => {
      if (isAuthenticated && isManagingAttendance) {
        try {
          setLoadingCouncilors(true);
          const response = await apiRequest<any[]>('/api/councilors');
          setCouncilors(response || []);
        } catch (error) {
          console.error('Error fetching councilors:', error);
          toast({
            title: "Erro",
            description: "Não foi possível carregar a lista de vereadores(as)",
            variant: "destructive"
          });
        } finally {
          setLoadingCouncilors(false);
        }
      }
    };
    
    fetchCouncilors();
  }, [isAuthenticated, isManagingAttendance, toast]);

  // Check if user already registered attendance
  const { data: userAttendance, refetch: refetchUserAttendance } = useQuery({
    queryKey: ["/api/events", eventId, "attendance", "user"],
    queryFn: async () => {
      const attendanceList = await apiRequest<any[]>(`/api/events/${eventId}/attendance`);
      return (attendanceList || []).find((a: any) => a.userId === user?.id);
    },
    enabled: !!eventId && isAuthenticated
  });
  
  const handleVoteSubmit = async () => {
    if (!currentDocumentId || !voteValue) return;
    
    try {
      await apiRequest(
        "POST",
        `/api/documents/${currentDocumentId}/vote`, 
        {
          vote: voteValue,
          comment: voteComment
        }
      );
      
      toast({
        title: "Voto registrado",
        description: "Seu voto foi registrado com sucesso."
      });
      
      refetchUserVotes();
      setIsVoteDialogOpen(false);
    } catch (error) {
      toast({
        title: "Erro",
        description: "Erro ao registrar voto. Tente novamente.",
        variant: "destructive"
      });
    }
  };
  
  const handleCouncilorAttendance = async (userId: string, status: string) => {
    if (!isAuthenticated || !eventId) return;
    
    // Optimistic update - add attendance immediately
    const councilor = councilors.find(c => c.id === userId);
    const newAttendanceRecord = {
      id: Date.now(), // Temporary ID
      eventId: eventId,
      userId: userId,
      status: status,
      notes: `Presença registrada por ${user?.name}`,
      registeredBy: user?.id,
      registeredAt: new Date().toISOString(),
      user: councilor
    };
    
    // Update local state immediately
    const existingIndex = localAttendance.findIndex(a => a.userId === userId);
    if (existingIndex >= 0) {
      // Update existing record
      const updatedAttendance = [...localAttendance];
      updatedAttendance[existingIndex] = { ...updatedAttendance[existingIndex], ...newAttendanceRecord };
      setLocalAttendance(updatedAttendance);
    } else {
      // Add new record
      setLocalAttendance(prev => [...prev, newAttendanceRecord]);
    }
    
    try {
      await apiRequest(
        "POST",
        `/api/events/${eventId}/attendance`,
        {
          userId,
          status,
          notes: `Presença registrada por ${user?.name}`,
          registeredBy: user?.id
        }
      );
      
      // Registrar ação na timeline
      const userName = councilor?.name || userId;
      addTimelineEntry(eventId, timelineActions.updateAttendance(userId, userName, status));
      
      // Refresh from server to get real IDs
      queryClient.invalidateQueries({ queryKey: [`/api/events/${eventId}/details`] });
      
      toast({
        title: "Presença registrada",
        description: `Presença do vereador(a) foi registrada como ${status}.`
      });
    } catch (error) {
      console.error('Error registering attendance:', error);
      
      // Revert optimistic update on error
      if (existingIndex >= 0) {
        const revertedAttendance = [...localAttendance];
        revertedAttendance.splice(existingIndex, 1);
        setLocalAttendance(revertedAttendance);
      } else {
        setLocalAttendance(prev => prev.filter(a => a.id !== newAttendanceRecord.id));
      }
      
      toast({
        title: "Erro",
        description: "Não foi possível registrar a presença do vereador(a).",
        variant: "destructive"
      });
    }
  };

  const handleAttendanceSubmit = async () => {
    if (!eventId || !user?.id) return;
    
    try {
      console.log("Tentando registrar presença para usuário:", user.id);
      
      await apiRequest(
        "POST",
        `/api/events/${eventId}/attendance`,
        {
          userId: user.id, // Enviar explicitamente o ID do usuário
          status: attendanceStatus,
          notes: attendanceNotes,
        }
      );
      
      // Registrar ação na timeline
      addTimelineEntry(eventId, timelineActions.updateAttendance(user.id, user.name || 'Usuário', attendanceStatus));
      
      toast({
        title: "Presença registrada",
        description: "Sua presença foi registrada com sucesso."
      });
      
      refetchUserAttendance();
      setIsAttendanceDialogOpen(false);
    } catch (error) {
      console.error("Erro ao registrar presença:", error);
      toast({
        title: "Erro",
        description: "Erro ao registrar presença. Tente novamente.",
        variant: "destructive"
      });
    }
  };
  
  const openVoteDialog = (documentId: number) => {
    setCurrentDocumentId(documentId);
    
    // Check if user already voted
    const existingVote = userVotes?.find((v: any) => v.documentId === documentId);
    if (existingVote) {
      setVoteValue(existingVote.vote);
      setVoteComment(existingVote.comment || "");
    } else {
      setVoteValue("");
      setVoteComment("");
    }
    
    setIsVoteDialogOpen(true);
  };

  // Sync local attendance with server data
  useEffect(() => {
    if (eventDetails?.attendance) {
      setLocalAttendance(eventDetails.attendance);
    }
  }, [eventDetails?.attendance]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  if (isError || !eventDetails) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <h2 className="text-2xl font-bold">Evento não encontrado</h2>
        <p className="text-muted-foreground">O evento solicitado não existe ou foi removido.</p>
        <Button onClick={() => navigate("/events")}>Voltar para Eventos</Button>
      </div>
    );
  }
  
  const { event, legislature, activities, attendance, eventDocuments } = {
    event: eventDetails,
    legislature: eventDetails.legislature,
    activities: eventDetails.activities || [],
    attendance: eventDetails.attendance || [],
    eventDocuments: eventDetails.documents || []
  };
  
  const formattedDate = formatEventDateSafe(event.eventDate);
  const formattedTime = event.eventTime;
  
  const mapUrl = event.mapUrl || 
    `https://maps.google.com/?q=${encodeURIComponent(event.location)}`;
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case "Aberto": return "bg-green-100 text-green-800";
      case "Cancelado": return "bg-red-100 text-red-800";
      case "Concluido": return "bg-blue-100 text-blue-800";
      case "Adiado": return "bg-yellow-100 text-yellow-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  const getYouTubeEmbedUrl = (url: string): string | undefined => {
    if (!url) return undefined;
    
    // Extract video ID from various YouTube URL formats
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    
    if (match && match[2].length === 11) {
      return `https://www.youtube.com/embed/${match[2]}`;
    }
    
    return undefined;
  };
  
  const getUserVoteForDocument = (documentId: number) => {
    return userVotes?.find((v: any) => v.documentId === documentId);
  };
  
  return (
    <div className="container px-4 sm:px-6 lg:px-8 mx-auto py-8 space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Evento #{event.eventNumber}
          </h1>
          <p className="text-xl text-muted-foreground">
            {event.description}
          </p>
        </div>
        <Badge className={`text-sm px-3 py-1 ${getStatusColor(event.status)}`}>
          {event.status}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Detalhes do Evento</CardTitle>
            <CardDescription>
              Informações sobre o evento na {legislature.number}ª Legislatura
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Data</p>
                  <p className="font-medium">{formattedDate}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Horário</p>
                  <p className="font-medium">{formattedTime}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Categoria</p>
                  <p className="font-medium">{event.category || 'Não informado'}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-3 sm:col-span-2">
                <MapPin className="w-5 h-5 text-muted-foreground" />
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">Local</p>
                  <p className="font-medium">{event.location}</p>
                  {mapUrl && (
                    <a 
                      href={mapUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:underline"
                    >
                      Ver no mapa
                    </a>
                  )}
                </div>
              </div>
            </div>
            
            <Separator />
            
            <div>
              <h3 className="mb-2 text-lg font-medium">Sobre</h3>
              <p className="text-muted-foreground">
                {event.description}
              </p>
            </div>

            {/* Video Card Section */}
            {event.videoUrl && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Vídeo da Sessão</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="max-w-md">
                    <div 
                      className="aspect-video rounded-lg overflow-hidden relative cursor-pointer group"
                      style={{
                        background: 'linear-gradient(135deg, #48654e 0%, #7FA653 100%)'
                      }}
                      onClick={() => window.open(event.videoUrl, '_blank')}
                    >
                      {/* Background overlay */}
                      <div className="absolute inset-0 bg-black bg-opacity-20"></div>
                      
                      {/* Content */}
                      <div className="relative z-10 flex flex-col items-center justify-center h-full text-white p-6">
                        {/* Brasão Municipal de Urânia */}
                        <div className="mb-3">
                          <div className="w-16 h-16 bg-white bg-opacity-90 rounded-full flex items-center justify-center">
                            <img
                              src={logoPath}
                              alt="Brasão Municipal de Urânia"
                              className="h-10 w-10 object-contain"
                            />
                          </div>
                        </div>
                        
                        {/* Play button */}
                        <div className="mb-4">
                          <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-300 shadow-lg">
                            <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z"/>
                            </svg>
                          </div>
                        </div>
                        
                        {/* Session info */}
                        <div className="text-center">
                          <div className="bg-black bg-opacity-60 px-4 py-2 rounded-lg mb-2">
                            <p className="text-sm font-medium uppercase tracking-wider">
                              SESSÃO ORDINÁRIA
                            </p>
                            <p className="text-lg font-bold">
                              CÂMARA MUNICIPAL DE JAÍBA
                            </p>
                          </div>
                          <p className="text-sm opacity-90">
                            {formattedDate}
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Event title below */}
                    <div className="mt-3 text-center">
                      <h4 className="font-semibold text-gray-800">
                        {event.category} #{event.eventNumber} - {formattedDate}
                      </h4>
                      <p className="text-sm text-gray-600 mt-1">
                        {event.description}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {!userAttendance && isAuthenticated && event.status === "Aberto" && (
              <div className="flex justify-end pt-4">
                <Button 
                  onClick={() => setIsAttendanceDialogOpen(true)}
                  className="gap-2"
                >
                  <Check className="w-4 h-4" />
                  Registrar Presença
                </Button>
              </div>
            )}
            
            {userAttendance && (
              <div className="flex items-center p-4 border rounded-md bg-green-50 border-green-200">
                <Check className="w-5 h-5 mr-2 text-green-600" />
                <span>Você registrou presença como <strong>{userAttendance.status}</strong></span>
              </div>
            )}
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Informações da Legislatura</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div>
                <h3 className="text-sm text-muted-foreground">Número</h3>
                <p className="font-medium">{legislature.number}ª Legislatura</p>
              </div>
              
              <div>
                <h3 className="text-sm text-muted-foreground">Período</h3>
                <p className="font-medium">
                  {format(new Date(legislature.startDate), "dd/MM/yyyy")} a {format(new Date(legislature.endDate), "dd/MM/yyyy")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        

      </div>
      
      <Tabs defaultValue="activities" className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="activities">Atividades</TabsTrigger>
          <TabsTrigger value="attendance">Lista de Presença</TabsTrigger>
          <TabsTrigger value="documents">Documentos</TabsTrigger>
          <TabsTrigger value="approvals">Votações</TabsTrigger>
          <TabsTrigger value="comments">Comentários</TabsTrigger>
          <TabsTrigger value="timeline">Linha do Tempo</TabsTrigger>
          <TabsTrigger value="gallery">Galeria</TabsTrigger>
        </TabsList>
        
        <TabsContent value="activities" className="pt-4">
          <div className="space-y-6">
            {/* Activity Management Section - Always show for admin users */}
            {isAuthenticated && user?.role === "admin" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="w-5 h-5" />
                    Atividades do Evento
                  </CardTitle>
                  <CardDescription>
                    Adicione ou remova atividades legislativas deste evento.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <EventActivityManager 
                    eventId={eventId} 
                    currentActivities={activities} 
                    onRefresh={() => {
                      queryClient.invalidateQueries({ queryKey: [`/api/events/${eventId}/details`] });
                    }}
                  />
                </CardContent>
              </Card>
            )}

            {/* Lista de Atividades Legislativas */}
            {activities.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Atividades Legislativas</CardTitle>
                  <CardDescription>
                    {activities.length} {activities.length === 1 ? 'atividade associada' : 'atividades associadas'} a este evento
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {activities.map((activity: any) => (
                    <Card key={activity.id} className="border-l-4 border-l-blue-500">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Badge variant="outline" className="font-semibold">
                                Atividade #{activity.activityNumber}
                              </Badge>
                            </div>
                            <p className="text-sm text-gray-700 mb-3">
                              {activity.description}
                            </p>

                            {/* Autores */}
                            {activity.authors && activity.authors.length > 0 && (
                              <div className="mb-2">
                                <span className="text-sm text-gray-600">
                                  Autores: {activity.authors.map((author: any) => author.name).join(', ')}
                                </span>
                              </div>
                            )}

                            {/* Data */}
                            <div>
                              <span className="text-sm text-gray-600">
                                Data: {format(new Date(activity.activityDate), "dd/MM/yyyy")}
                              </span>
                            </div>
                          </div>

                          {/* Botões de Ação Alinhados à Direita */}
                          <div className="flex items-center gap-2">
                            <Link href={`/atividades/${activity.id}`}>
                              <Button 
                                variant="outline" 
                                size="icon"
                                title="Ver Detalhes"
                                data-testid={`button-view-activity-${activity.id}`}
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                            </Link>

                            {activity.filePath && (
                              <Button 
                                variant="outline" 
                                size="icon"
                                title="Download PDF"
                                onClick={async () => {
                                  try {
                                    const response = await fetch(`/api/files/activities/${activity.id}`);
                                    if (!response.ok) throw new Error('Erro ao baixar arquivo');
                                    
                                    const blob = await response.blob();
                                    const url = window.URL.createObjectURL(blob);
                                    const link = document.createElement('a');
                                    link.href = url;
                                    link.download = `atividade-${activity.activityNumber}.pdf`;
                                    document.body.appendChild(link);
                                    link.click();
                                    document.body.removeChild(link);
                                    window.URL.revokeObjectURL(url);
                                  } catch (error) {
                                    console.error('Erro ao baixar arquivo:', error);
                                  }
                                }}
                                data-testid={`button-download-activity-${activity.id}`}
                              >
                                <Download className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Empty state for when no activities are present */}
            {activities.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <FileText className="w-12 h-12 mb-4 text-muted-foreground" />
                <h3 className="text-xl font-medium">Nenhuma atividade registrada</h3>
                <p className="text-muted-foreground">Este evento ainda não possui atividades legislativas.</p>
              </div>
            )}
            

          </div>
        </TabsContent>
        
        <TabsContent value="gallery" className="pt-4">
          <EventImageGallery eventId={eventId} isAdmin={isAuthenticated && user?.role === "admin"} />
        </TabsContent>

        <TabsContent value="attendance" className="pt-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Lista de Presença</h2>
              {isAuthenticated && user?.role === "admin" && (
                <Button 
                  variant="outline" 
                  onClick={() => setIsManagingAttendance(!isManagingAttendance)}
                  className="gap-2"
                >
                  {isManagingAttendance ? (
                    <>
                      <X className="w-4 h-4" />
                      Cancelar
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      Gerenciar Presenças
                    </>
                  )}
                </Button>
              )}
            </div>
            
            {isManagingAttendance && isAuthenticated && user?.role === "admin" && (
              <Card className="mb-6">
                <CardHeader>
                  <CardTitle className="text-lg">Registrar Presenças</CardTitle>
                  <CardDescription>Registre a presença dos vereadores neste evento</CardDescription>
                </CardHeader>
                <CardContent>
                  {loadingCouncilors ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {councilors.length === 0 ? (
                        <p>Nenhum vereador encontrado</p>
                      ) : (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                          {councilors.map((councilor) => {
                            const councilAttendance = localAttendance.find((a: any) => a.userId === councilor.id);
                            
                            return (
                              <Card key={councilor.id} className={councilAttendance ? "border-green-200" : ""}>
                                <CardContent className="p-4">
                                  <div className="flex flex-col space-y-3">
                                    <div className="flex items-center gap-3">
                                      <Avatar>
                                        <AvatarImage src={councilor.profileImageUrl || ""} alt={councilor.name} />
                                        <AvatarFallback>{councilor.name?.substring(0, 2) || "?"}</AvatarFallback>
                                      </Avatar>
                                      <div>
                                        <p className="font-medium">{councilor.name}</p>
                                        <p className="text-sm text-muted-foreground">Vereador</p>
                                      </div>
                                    </div>
                                    
                                    {councilAttendance ? (
                                      <div className="flex items-center p-2 bg-green-50 rounded-md">
                                        <Check className="w-4 h-4 mr-2 text-green-600" />
                                        <span className="text-sm">Registrado como <strong>{councilAttendance.status}</strong></span>
                                      </div>
                                    ) : (
                                      <div className="flex gap-2 mt-2">
                                        <Button 
                                          size="sm" 
                                          className="flex-1"
                                          onClick={() => handleCouncilorAttendance(councilor.id, "Presente")}
                                        >
                                          Presente
                                        </Button>
                                        <Button 
                                          size="sm" 
                                          variant="outline"
                                          className="flex-1"
                                          onClick={() => handleCouncilorAttendance(councilor.id, "Justificado")}
                                        >
                                          Justificar
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                </CardContent>
                              </Card>
                            );
                          })}
                        </div>
                      )}
                      
                      <div className="flex justify-end">
                        <Button 
                          variant="ghost" 
                          onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/events", eventId, "attendance"] })}
                          className="gap-2"
                        >
                          <RefreshCw className="w-4 h-4" />
                          Atualizar Lista
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            
            {localAttendance.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <UserCheck className="w-12 h-12 mb-4 text-muted-foreground" />
                <h3 className="text-xl font-medium">Nenhuma presença registrada</h3>
                <p className="text-muted-foreground">Ainda não há registros de presença para este evento.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vereador</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Registrado em</TableHead>
                    <TableHead>Observações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {localAttendance.map((record: any) => (
                    <TableRow key={record.id}>
                      <TableCell className="flex items-center gap-2">
                        <Avatar className="w-6 h-6">
                          <AvatarImage src={record.user?.profileImageUrl || ""} alt={record.user?.name} />
                          <AvatarFallback>{record.user?.name?.substring(0, 2) || "?"}</AvatarFallback>
                        </Avatar>
                        <span>{record.user?.name}</span>
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant="outline"
                          className={
                            record.status === "Presente" 
                              ? "bg-green-100 text-green-800 hover:bg-green-100" 
                              : record.status === "Ausente" 
                                ? "bg-red-100 text-red-800 hover:bg-red-100"
                                : "bg-yellow-100 text-yellow-800 hover:bg-yellow-100"
                          }
                        >
                          {record.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {record.registeredAt 
                          ? format(new Date(record.registeredAt), "PPp", { locale: ptBR })
                          : "-"}
                      </TableCell>
                      <TableCell>{record.notes || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
        
        <TabsContent value="documents" className="pt-4">
          {isAuthenticated && user?.role === "admin" ? (
            <EventDocumentManager 
              eventId={eventId} 
              associatedDocuments={eventDetails.documents || []}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Documentos</h2>
              </div>
              
              {!eventDetails.documents || eventDetails.documents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <FileText className="w-12 h-12 mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-medium">Nenhum documento registrado</h3>
                  <p className="text-muted-foreground">Este evento ainda não possui documentos associados.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Documentos do Evento</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Número</TableHead>
                            <TableHead>Tipo</TableHead>
                            <TableHead>Data</TableHead>
                            <TableHead>Autor</TableHead>
                            <TableHead>Situação</TableHead>
                            <TableHead>Arquivo</TableHead>
                            <TableHead className="text-right">Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {eventDetails.documents.map((document: any) => (
                            <TableRow key={document.id}>
                              <TableCell className="font-medium">{document.documentNumber}</TableCell>
                              <TableCell>{document.documentType}</TableCell>
                              <TableCell>
                                {document.documentDate ? formatDateSimpleSafe(document.documentDate) : "-"}
                              </TableCell>
                              <TableCell>{document.authorType}</TableCell>
                              <TableCell>
                                <Badge 
                                  variant="outline"
                                  className={
                                    document.status === "Vigente" 
                                      ? "bg-green-100 text-green-800 hover:bg-green-100" 
                                      : document.status === "Revogada" 
                                        ? "bg-red-100 text-red-800 hover:bg-red-100"
                                        : "bg-yellow-100 text-yellow-800 hover:bg-yellow-100"
                                  }
                                >
                                  {document.status}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {document.fileName ? (
                                  <Button 
                                    variant="ghost" 
                                    size="sm" 
                                    onClick={() => window.open(`/api/files/documents/${document.id}`, '_blank')}
                                    className="gap-1"
                                  >
                                    <FileText className="h-4 w-4" />
                                    <span className="max-w-[100px] truncate">{document.fileName}</span>
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button 
                                  variant="outline" 
                                  size="sm" 
                                  onClick={() => navigate(`/documents/${document.id}`)}
                                >
                                  Detalhes
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}
        </TabsContent>
        
        <TabsContent value="approvals" className="pt-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Votações das Atividades Legislativas</h2>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">
                  <Vote className="w-3.5 h-3.5 mr-1" />
                  {activities.length} {activities.length === 1 ? 'Atividade' : 'Atividades'}
                </Badge>
              </div>
            </div>
            
            {activities.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Vote className="w-12 h-12 mb-4 text-muted-foreground" />
                <h3 className="text-lg font-medium">Nenhuma atividade no evento</h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  Este evento não possui atividades legislativas para exibir votações.
                </p>
              </div>
            ) : (
              <div className="border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Número</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Estatísticas de Votação</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activities.map((activity: any) => (
                      <TableRow key={activity.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <span>#{activity.activityNumber}</span>
                            <Badge variant="outline" className="text-xs">
                              {activity.activityType || activity.type}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          {format(new Date(activity.activityDate), "dd/MM/yyyy")}
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant="secondary" 
                            className="bg-blue-100 text-blue-800"
                          >
                            {activity.activityType || activity.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="truncate" title={activity.description}>
                            {activity.description}
                          </div>
                        </TableCell>
                        <TableCell>
                          <VotingStats 
                            activityId={activity.id} 
                            eventId={eventId} 
                            localStats={localVotingStats[`${activity.id}-${eventId}`]} 
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => {
                              setSelectedActivity(activity);
                              setSelectedActivityId(activity.id);
                              setApprovalComment("");
                              setActivityVote(null);
                              setIsApprovalDialogOpen(true);
                              
                              // Buscar o voto do usuário para esta atividade se estiver autenticado
                              if (isAuthenticated && user?.id) {
                                apiRequest<any>(`/api/activities/${activity.id}/votes/my?eventId=${eventId}`)
                                  .then(response => {
                                    if (response) {
                                      setActivityVote(response.vote);
                                    }
                                  })
                                  .catch(err => console.error("Erro ao buscar voto do usuário:", err));
                              }
                            }}
                          >
                            <Vote className="w-4 h-4 mr-1" />
                            Ver Votações
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>
        
        <TabsContent value="comments" className="pt-4">
          <div className="space-y-6">
            <h2 className="text-xl font-bold">Comentários do Evento</h2>
            <EventCommentsWithMentions eventId={eventId} />
          </div>
        </TabsContent>
        
        <TabsContent value="timeline" className="pt-4">
          <div className="space-y-6">
            <h2 className="text-xl font-bold">Linha do Tempo do Evento</h2>
            <EventTimeline eventId={eventId} />
          </div>
        </TabsContent>
      </Tabs>
      
      {/* Dialogs for voting and attendance confirmation */}      
      <Dialog open={isVoteDialogOpen} onOpenChange={setIsVoteDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Votar no Documento</DialogTitle>
            <DialogDescription>
              Registre seu voto e comentário opcional para este documento.
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Selecione seu voto:</h4>
              <div className="flex flex-wrap gap-2">
                <VoteOption 
                  value="Favorável" 
                  label="Favorável" 
                  selected={voteValue === "Favorável"} 
                  onClick={() => setVoteValue("Favorável")} 
                />
                <VoteOption 
                  value="Contrário" 
                  label="Contrário" 
                  selected={voteValue === "Contrário"} 
                  onClick={() => setVoteValue("Contrário")} 
                />
                <VoteOption 
                  value="Abstenção" 
                  label="Abstenção" 
                  selected={voteValue === "Abstenção"} 
                  onClick={() => setVoteValue("Abstenção")} 
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Comentário (opcional):</h4>
              <Textarea 
                placeholder="Adicione um comentário ao seu voto"
                value={voteComment}
                onChange={(e) => setVoteComment(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsVoteDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleVoteSubmit} disabled={!voteValue}>Enviar Voto</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isAttendanceDialogOpen} onOpenChange={setIsAttendanceDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Registrar Presença</DialogTitle>
            <DialogDescription>
              Confirme sua presença neste evento.
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Status:</h4>
              <Select value={attendanceStatus} onValueChange={setAttendanceStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Presente">Presente</SelectItem>
                  <SelectItem value="Atrasado">Atrasado</SelectItem>
                  <SelectItem value="Justificado">Justificado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Observações (opcional):</h4>
              <Textarea 
                placeholder="Adicione uma observação se necessário"
                value={attendanceNotes}
                onChange={(e) => setAttendanceNotes(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAttendanceDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleAttendanceSubmit}>Confirmar Presença</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Aprovação de Atividade */}
      <Dialog open={isApprovalDialogOpen} onOpenChange={setIsApprovalDialogOpen}>
        <DialogContent className="sm:max-w-[1200px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Analisar Atividade Legislativa</DialogTitle>
            <DialogDescription>
              Revise o arquivo da atividade e aprove ou rejeite a solicitação.
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-4">
            {selectedActivity && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Coluna 1 - Informações da atividade */}
                <div className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-lg font-medium">{selectedActivity.description}</h3>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{selectedActivity.activityType}</Badge>
                      <span className="text-sm text-muted-foreground">Nº {selectedActivity.activityNumber}</span>
                    </div>
                    <p className="text-sm flex items-center gap-1">
                      <Calendar className="w-4 h-4" /> 
                      {new Date(selectedActivity.activityDate).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  
                  {/* Seção de votação do usuário */}
                  {(user?.role === 'councilor' || user?.role === 'admin') && (
                    <div className="space-y-3 pt-4 border-t">
                      <h4 className="font-medium">Seu voto</h4>
                      <div className="space-y-3">
                        <div className="flex justify-between gap-3">
                          <Button
                            variant={activityVote === true ? "default" : "outline"} 
                            className={`flex-1 ${activityVote === true ? 'bg-green-600 hover:bg-green-700' : ''}`}
                            onClick={() => {
                              setActivityVote(true);
                              activityVoteMutation.mutate({
                                activityId: selectedActivityId!,
                                vote: true
                              });
                            }}
                            disabled={activityVoteMutation.isPending || removeVoteMutation.isPending}
                          >
                            <ThumbsUp className="mr-2 h-4 w-4" />
                            Aprovar
                          </Button>
                          <Button
                            variant={activityVote === false ? "default" : "outline"}
                            className={`flex-1 ${activityVote === false ? 'bg-red-600 hover:bg-red-700' : ''}`}
                            onClick={() => {
                              setActivityVote(false);
                              activityVoteMutation.mutate({
                                activityId: selectedActivityId!,
                                vote: false
                              });
                            }}
                            disabled={activityVoteMutation.isPending || removeVoteMutation.isPending}
                          >
                            <ThumbsDown className="mr-2 h-4 w-4" />
                            Rejeitar
                          </Button>
                        </div>
                        
                        {/* Botão para desfazer voto - só aparece se o usuário já votou */}
                        {(activityVote !== null && activityVote !== undefined) && (
                          <Button
                            variant="outline"
                            className="w-full border-orange-300 text-orange-600 hover:bg-orange-50"
                            onClick={() => {
                              removeVoteMutation.mutate({
                                activityId: selectedActivityId!
                              });
                            }}
                            disabled={activityVoteMutation.isPending || removeVoteMutation.isPending}
                          >
                            <X className="mr-2 h-4 w-4" />
                            Desfazer Voto
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                
                {/* Coluna 2 - Últimos votos e votação administrativa */}
                <div className="space-y-6">
                  {/* Lista dos últimos votos */}
                  {activityVotesData?.votes?.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-medium">Últimos votos</h4>
                      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                        {activityVotesData.votes.map((vote: any) => (
                          <div key={vote.id} className="flex items-center gap-2 text-sm p-2 rounded-md bg-gray-50">
                            <Avatar className="w-8 h-8">
                              <AvatarImage src={vote.user?.profileImageUrl || ''} />
                              <AvatarFallback>{vote.user?.name?.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                              <span className="font-medium">{vote.user?.name}</span>
                              <div className="flex items-center gap-1 mt-1">
                                {vote.vote ? (
                                  <ThumbsUp className="w-4 h-4 text-green-500" />
                                ) : (
                                  <ThumbsDown className="w-4 h-4 text-red-500" />
                                )}
                                <span className="text-xs text-muted-foreground">
                                  {vote.vote ? 'Aprovou' : 'Rejeitou'}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {/* Seção de votação administrativa */}
                  {user?.role === 'admin' && (
                    <div className="space-y-4 pt-4 border-t">
                      <div className="flex items-center justify-between">
                        
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              // Função para aprovar todos (será passada para AdminVotingSection)
                              const adminVotingComponent = document.querySelector('[data-voting-section]');
                              if (adminVotingComponent) {
                                const event = new CustomEvent('approveAll');
                                adminVotingComponent.dispatchEvent(event);
                              }
                            }}
                            className="bg-green-50 text-green-700 border-green-200 hover:bg-green-100"
                          >
                            <ThumbsUp className="w-4 h-4 mr-1" />
                            Selecionar Todos
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              // Função para limpar seleção (será passada para AdminVotingSection)
                              const adminVotingComponent = document.querySelector('[data-voting-section]');
                              if (adminVotingComponent) {
                                const event = new CustomEvent('clearSelection');
                                adminVotingComponent.dispatchEvent(event);
                              }
                            }}
                            className="text-gray-600 hover:bg-gray-100"
                          >
                            <X className="w-4 h-4 mr-1" />
                            Limpar
                          </Button>
                          
                        </div>
                      </div>
                      
                      {councilors.length === 0 && (
                        <div className="text-center p-4 text-muted-foreground">
                          <p>Carregando vereadores...</p>
                          <p className="text-xs mt-1">Se não carregar automaticamente, clique em "Atualizar Lista"</p>
                        </div>
                      )}
                      
                      {councilors.length > 0 && (
                        <AdminVotingSection 
                          activityId={selectedActivityId!}
                          eventId={eventId}
                          councilors={councilors}
                          existingVotes={activityVotesData?.votes || []}
                          onVotesRegistered={() => {
                            refetchActivityVotes();
                          }}
                          onOptimisticUpdate={(votes) => {
                            // Update local voting stats optimistically
                            const statsKey = `${selectedActivityId}-${eventId}`;
                            const currentStats = queryClient.getQueryData(["/api/activities", selectedActivityId, "votes/stats", eventId]) || {
                              totalVotes: 0,
                              approveCount: 0,
                              rejectCount: 0,
                              approvePercentage: 0,
                              rejectPercentage: 0
                            };
                            
                            const newStats = {
                              ...currentStats,
                              totalVotes: currentStats.totalVotes + votes.length,
                              approveCount: currentStats.approveCount + votes.filter(v => v.vote).length,
                              rejectCount: currentStats.rejectCount + votes.filter(v => !v.vote).length
                            };
                            
                            newStats.approvePercentage = Math.round((newStats.approveCount / newStats.totalVotes) * 100);
                            newStats.rejectPercentage = Math.round((newStats.rejectCount / newStats.totalVotes) * 100);
                            
                            setLocalVotingStats(prev => ({
                              ...prev,
                              [statsKey]: newStats
                            }));
                          }}
                        />
                      )}
                    </div>
                  )}
                  
                 
                </div>
                
                {/* Coluna 3 - Visualização do arquivo */}
                <div>
                  {selectedActivity.fileName ? (
                    <div className="border rounded-md p-3 h-full">
                      <h4 className="font-medium mb-2 flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        Arquivo: {selectedActivity.fileName}
                      </h4>
                      <iframe 
                        ref={filePreviewRef}
                        src={`/api/files/activities/${selectedActivity.id}?download=false`}
                        className="w-full h-[400px] border rounded"
                        title="Visualização do documento"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full border rounded-md p-6 text-muted-foreground">
                      <div className="text-center">
                        <FileText className="w-12 h-12 mx-auto mb-2 opacity-20" />
                        <p>Nenhum arquivo anexado a esta atividade</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsApprovalDialogOpen(false)}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Componente para exibir estatísticas de votação
function VotingStats({ activityId, eventId, localStats }: { activityId: number; eventId: number; localStats?: any }) {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["/api/activities", activityId, "votes/stats", eventId],
    queryFn: async () => {
      const response = await apiRequest<{
        totalVotes: number;
        approveCount: number;
        rejectCount: number;
        approvePercentage: number;
        rejectPercentage: number;
      }>(`/api/activities/${activityId}/votes/stats?eventId=${eventId}`);
      return response;
    }
  });

  // Use local stats if available, otherwise use server data
  const displayStats = localStats || stats;

  if (isLoading && !localStats) {
    return (
      <div className="flex items-center justify-center w-32 h-8">
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  if (!displayStats || displayStats.totalVotes === 0) {
    return (
      <div className="text-sm text-muted-foreground">
        Sem votos
      </div>
    );
  }

  return (
    <div className="space-y-2 min-w-[200px]">
      {/* Barra de progresso visual */}
      <div className="flex h-2 bg-gray-200 rounded-full overflow-hidden">
        {displayStats.approvePercentage > 0 && (
          <div 
            className="bg-green-500 h-full"
            style={{ width: `${displayStats.approvePercentage}%` }}
          />
        )}
        {displayStats.rejectPercentage > 0 && (
          <div 
            className="bg-red-500 h-full"
            style={{ width: `${displayStats.rejectPercentage}%` }}
          />
        )}
      </div>
      
      {/* Detalhes dos votos */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
          <span>{displayStats.approveCount} ({displayStats.approvePercentage}%)</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 bg-red-500 rounded-full"></div>
          <span>{displayStats.rejectCount} ({displayStats.rejectPercentage}%)</span>
        </div>
      </div>
      
      {/* Total de votos */}
      <div className="text-xs text-center text-muted-foreground">
        Total: {displayStats.totalVotes} votos
      </div>
    </div>
  );
}