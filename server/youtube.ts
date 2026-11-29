interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string;
  viewCount?: string;
  duration?: string;
  url: string;
}

interface YouTubeChannel {
  id: string;
  name: string;
  description: string;
  subscriberCount?: string;
  videoCount?: string;
}

class YouTubeService {
  private apiKey: string;
  private baseUrl = 'https://www.googleapis.com/youtube/v3';

  constructor() {
    this.apiKey = process.env.GOOGLE_API_KEY || '';
  }

  private isConfigured(): boolean {
    return !!this.apiKey;
  }

  async getChannelIdFromHandle(handle: string): Promise<string | null> {
    if (!this.isConfigured()) {
      console.log('YouTube API não configurada - chave ausente');
      return null;
    }

    try {
      // Remove @ se presente
      const cleanHandle = handle.replace('@', '');
      
      const response = await fetch(
        `${this.baseUrl}/channels?part=id&forHandle=${cleanHandle}&key=${this.apiKey}`
      );

      if (!response.ok) {
        throw new Error(`Erro na API do YouTube: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.items && data.items.length > 0) {
        return data.items[0].id;
      }

      return null;
    } catch (error) {
      console.error('Erro ao buscar channel ID:', error);
      return null;
    }
  }

  async getLatestVideos(channelHandle: string, maxResults: number = 3): Promise<YouTubeVideo[]> {
    if (!this.isConfigured()) {
      console.log('YouTube API não configurada - vídeos indisponíveis');
      return [];
    }

    try {
      // Primeiro, obter o ID do canal
      const channelId = await this.getChannelIdFromHandle(channelHandle);
      
      if (!channelId) {
        console.log('Canal não encontrado - vídeos indisponíveis');
        return [];
      }

      // Buscar vídeos mais recentes usando a playlist de uploads
      const uploadsPlaylistId = channelId.replace('UC', 'UU');
      
      const response = await fetch(
        `${this.baseUrl}/playlistItems?part=snippet&playlistId=${uploadsPlaylistId}&maxResults=${maxResults}&order=date&key=${this.apiKey}`
      );

      if (!response.ok) {
        throw new Error(`Erro na API do YouTube: ${response.status}`);
      }

      const data = await response.json();

      const videos: YouTubeVideo[] = data.items.map((item: any) => ({
        id: item.snippet.resourceId.videoId,
        title: item.snippet.title,
        description: item.snippet.description,
        thumbnailUrl: item.snippet.thumbnails.medium?.url || item.snippet.thumbnails.default?.url,
        publishedAt: item.snippet.publishedAt,
        url: `https://www.youtube.com/watch?v=${item.snippet.resourceId.videoId}`
      }));

      return videos;
    } catch (error) {
      console.error('Erro ao buscar vídeos:', error);
      return [];
    }
  }

  async getChannelInfo(channelHandle: string): Promise<YouTubeChannel | null> {
    if (!this.isConfigured()) {
      return null;
    }

    try {
      const channelId = await this.getChannelIdFromHandle(channelHandle);
      
      if (!channelId) {
        return null;
      }

      const response = await fetch(
        `${this.baseUrl}/channels?part=snippet,statistics&id=${channelId}&key=${this.apiKey}`
      );

      if (!response.ok) {
        throw new Error(`Erro na API do YouTube: ${response.status}`);
      }

      const data = await response.json();

      if (data.items && data.items.length > 0) {
        const channel = data.items[0];
        return {
          id: channel.id,
          name: channel.snippet.title,
          description: channel.snippet.description,
          subscriberCount: channel.statistics.subscriberCount,
          videoCount: channel.statistics.videoCount
        };
      }

      return null;
    } catch (error) {
      console.error('Erro ao buscar informações do canal:', error);
      return null;
    }
  }
}

export const youtubeService = new YouTubeService();
export type { YouTubeVideo, YouTubeChannel };