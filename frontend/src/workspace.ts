export interface WorkspaceData {
  [key: string]: any;
  org: Record<string, any>;
  role: string;
  demo: boolean;
  customers: any[];
  imports: any[];
  activities: any[];
  templates: any[];
  stopped_numbers: any[];
  mobile_consents: any[];
  customer_aliases: any[];
  today: any[];
  audit_log: any[];
}
export interface Props {
  data: WorkspaceData;
  call: (name: string, payload: Record<string, any>) => Promise<any>;
  refresh: () => Promise<void>;
  tab: string;
}
