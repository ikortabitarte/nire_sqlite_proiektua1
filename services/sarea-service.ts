import NetInfo, { NetInfoState } from "@react-native-community/netinfo";

class SareaService {
  private static instance: SareaService;

  private constructor() {}

  static getInstance() {
    if (!SareaService.instance) {
      SareaService.instance = new SareaService();
    }
    return SareaService.instance;
  }

  // Egoera lortzeko metodoa
  async getCurrentStatus() {
    const state = await NetInfo.fetch();
    return {
      isConnected: state.isConnected,
      isInternetReachable: state.isInternetReachable,
      type: state.type,
    };
  }

  // jakitzeko une oro konexioa dagoen ala ez
  subscribe(callback: (state: NetInfoState) => void) {
    return NetInfo.addEventListener(callback);
  }
}

export default SareaService.getInstance();