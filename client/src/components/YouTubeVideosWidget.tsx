import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from "@/components/ui/card";
import { Eye, Calendar, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string;
  viewCount?: string;
  url: string;
}

const YouTubeVideosWidget: React.FC = () => {
  const { data: videos, isLoading, error } = useQuery<YouTubeVideo[]>({
    queryKey: ['/api/public/youtube/videos'],
    queryFn: async () => {
      const response = await fetch('/api/public/youtube/videos?limit=3');
      if (!response.ok) {
        throw new Error('Erro ao buscar vídeos');
      }
      return response.json();
    },
    refetchInterval: 5 * 60 * 1000, // Refetch a cada 5 minutos
  });

  const formatPublishDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateString;
    }
  };

  const truncateTitle = (title: string, maxLength: number = 50) => {
    return title.length > maxLength ? title.substring(0, maxLength) + '...' : title;
  };

  const truncateDescription = (description: string, maxLength: number = 100) => {
    return description.length > maxLength ? description.substring(0, maxLength) + '...' : description;
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[...Array(3)].map((_, index) => (
          <Card key={index} className="overflow-hidden">
            <div className="animate-pulse">
              <div className="aspect-video bg-gray-300"></div>
              <CardContent className="p-4">
                <div className="h-4 bg-gray-300 rounded mb-2"></div>
                <div className="h-3 bg-gray-300 rounded mb-3"></div>
                <div className="h-3 bg-gray-300 rounded w-1/2"></div>
              </CardContent>
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">Erro ao carregar vídeos do YouTube</p>
      </div>
    );
  }

  if (!videos || videos.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">Nenhum vídeo encontrado</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {videos.map((video) => (
        <Card key={video.id} className="overflow-hidden hover:shadow-lg transition-shadow duration-300">
          <div 
            className="relative aspect-video bg-gray-200 cursor-pointer group" 
            onClick={() => window.open(video.url, '_blank')}
          >
            <img 
              src={video.thumbnailUrl}
              alt={video.title}
              className="w-full h-full object-cover"
              onError={(e) => {
                // Fallback para thumbnail padrão do YouTube caso a imagem falhe
                const videoId = video.url.split('v=')[1]?.split('&')[0];
                if (videoId) {
                  e.currentTarget.src = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
                }
              }}
            />
            <div className="absolute inset-0 bg-black bg-opacity-40 group-hover:bg-opacity-30 transition-all duration-300 flex items-center justify-center">
              <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z"/>
                </svg>
              </div>
            </div>
          </div>
          <CardContent className="p-4">
            <h3 className="font-semibold text-base mb-2" style={{color: '#48654e'}}>
              {truncateTitle(video.title)}
            </h3>
            <p className="text-gray-600 text-sm mb-3 line-clamp-2">
              {truncateDescription(video.description)}
            </p>
            <div className="flex items-center justify-between text-xs text-gray-500">
              {video.viewCount && (
                <div className="flex items-center">
                  <Eye className="h-3 w-3 mr-1" />
                  <span>{video.viewCount} visualizações</span>
                </div>
              )}
              <div className="flex items-center">
                <Calendar className="h-3 w-3 mr-1" />
                <span>{formatPublishDate(video.publishedAt)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default YouTubeVideosWidget;