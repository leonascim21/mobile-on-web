import { allow, native } from './base'

// iOS no longer says anything about the carrier. 4 is 5G.
export default native('ExpoCellular', {
  allowsVoip: true, carrier: null, isoCountryCode: null, mobileCountryCode: null, mobileNetworkCode: null,
  allowsVoipAsync: async () => true, getIsoCountryCodeAsync: async () => null, getCarrierNameAsync: async () => null, getMobileCountryCodeAsync: async () => null, getMobileNetworkCodeAsync: async () => null,
  getCellularGenerationAsync: async () => 4, getPermissionsAsync: allow(), requestPermissionsAsync: allow(),
})
