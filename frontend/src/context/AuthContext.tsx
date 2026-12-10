import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  User,
  Organization,
  loginApi,
  registerApi,
  logoutApi,
  refreshApi,
  getMeApi,
  getOrganizationsApi,
} from '../services/auth.service';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  activeOrg: Organization | null;
  organizations: Organization[];
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { name: string; email: string; password: string; organizationName?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshOrganizations: () => Promise<void>;
  setActiveOrg: (org: Organization | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrg, setActiveOrg] = useState<Organization | null>(null);

  const fetchUserOrgs = useCallback(async () => {
    try {
      const orgs = await getOrganizationsApi();
      setOrganizations(orgs);
      if (orgs.length > 0 && !activeOrg) {
        setActiveOrg(orgs[0]);
      }
    } catch {
      setOrganizations([]);
    }
  }, [activeOrg]);

  // Silent session restoration on initial application mount
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      try {
        const { user: refreshedUser } = await refreshApi();
        if (isMounted) {
          setUser(refreshedUser);
          const orgs = await getOrganizationsApi();
          setOrganizations(orgs);
          if (orgs.length > 0) {
            setActiveOrg(orgs[0]);
          }
        }
      } catch {
        // No active refresh session found — standard unauthenticated state
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    initSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (input: { email: string; password: string }) => {
    const { user: loggedInUser } = await loginApi(input);
    setUser(loggedInUser);
    const orgs = await getOrganizationsApi();
    setOrganizations(orgs);
    if (orgs.length > 0) {
      setActiveOrg(orgs[0]);
    }
  };

  const register = async (input: {
    name: string;
    email: string;
    password: string;
    organizationName?: string;
  }) => {
    const { user: registeredUser } = await registerApi(input);
    setUser(registeredUser);
    const orgs = await getOrganizationsApi();
    setOrganizations(orgs);
    if (orgs.length > 0) {
      setActiveOrg(orgs[0]);
    }
  };

  const logout = async () => {
    await logoutApi();
    setUser(null);
    setOrganizations([]);
    setActiveOrg(null);
  };

  const refreshUser = async () => {
    try {
      const updatedUser = await getMeApi();
      setUser(updatedUser);
      await fetchUserOrgs();
    } catch (err) {
      console.error('Failed to refresh user profile:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        activeOrg,
        organizations,
        login,
        register,
        logout,
        refreshUser,
        refreshOrganizations: fetchUserOrgs,
        setActiveOrg,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
