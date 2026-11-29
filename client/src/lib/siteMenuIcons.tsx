import {
  Archive, BarChart3, BookOpen, Building, Calendar, ClipboardList, DollarSign,
  Edit3, ExternalLink, Eye, FileEdit, FileText, Folder, Gavel, HelpCircle,
  Home, Lightbulb, Link2, MessageSquareText, Phone, Scale, ScrollText, Shield,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { menuIconNames } from "@shared/siteMenus";

export const menuIconMap: Record<(typeof menuIconNames)[number], LucideIcon | null> = {
  None: null, Home, Users, Building, FileText, Calendar, Phone, Shield, ClipboardList,
  BarChart3, HelpCircle, DollarSign, Eye, Archive, Lightbulb, Scale, ScrollText,
  BookOpen, ExternalLink, Edit3, FileEdit, Gavel, Folder, Link2, MessageSquareText,
};
