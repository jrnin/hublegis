import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { ModuleAccessSettings, ModuleAccessConfig, AccessModule } from "@shared/moduleAccess";

export interface MyModuleAccess {
  role: string;
  modules: AccessModule[];
}

export const moduleAccessMineKey = ["/api/module-access/mine"] as const;
export const moduleAccessSettingsKey = ["/api/module-access/settings"] as const;

export function useModuleAccess() {
  return useQuery<MyModuleAccess>({
    queryKey: moduleAccessMineKey,
    queryFn: () => apiRequest<MyModuleAccess>("/api/module-access/mine"),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
    retry: false,
  });
}

export function useModuleAccessSettings(options: { enabled?: boolean } = {}) {
  return useQuery<ModuleAccessSettings>({
    queryKey: moduleAccessSettingsKey,
    queryFn: () => apiRequest<ModuleAccessSettings>("/api/module-access/settings"),
    enabled: options.enabled ?? true,
    retry: false,
  });
}

export function useSaveModuleAccess() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (settings: ModuleAccessSettings) => {
      const response = await apiRequest("PUT", "/api/module-access/settings", settings);
      return response.json() as Promise<ModuleAccessSettings>;
    },
    onSuccess: async (settings) => {
      client.setQueryData(moduleAccessSettingsKey, settings);
      await client.invalidateQueries({ queryKey: moduleAccessMineKey });
    },
  });
}

export function copyPermissions(config: ModuleAccessConfig): ModuleAccessConfig {
  return {
    restricted: [...config.restricted],
    councilor: [...config.councilor],
    executive: [...config.executive],
  };
}
