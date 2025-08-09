export class ValidationService {
  static validateIP(ip) {
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (!ipRegex.test(ip)) return false;
    
    const parts = ip.split('.');
    return parts.every(part => {
      const num = parseInt(part, 10);
      return num >= 0 && num <= 255;
    });
  }

  static validateDomain(domain) {
    if (!domain || typeof domain !== 'string') return false;
    if (domain.length < 1 || domain.length > 253) return false;
    
    // Allow IP addresses as well as domain names
    if (this.validateIP(domain)) return true;
    
    // Domain name validation
    const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?)*$/;
    return domainRegex.test(domain);
  }

  static validateServerName(name) {
    return name && 
           typeof name === 'string' && 
           name.trim().length >= 1 && 
           name.trim().length <= 50;
  }

  static validateServerData(data) {
    const errors = [];
    
    if (!this.validateServerName(data.name)) {
      errors.push('Server name must be 1-50 characters long');
    }
    
    if (!this.validateIP(data.ip)) {
      errors.push('Invalid IPv4 address format');
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  static validateDNSCheckData(data) {
    const errors = [];
    
    if (!this.validateDomain(data.domain)) {
      errors.push('Invalid domain name format');
    }
    
    if (!Array.isArray(data.serverIds) || data.serverIds.length === 0) {
      errors.push('At least one server ID must be provided');
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

export default ValidationService;