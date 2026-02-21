import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { wsService } from '../api/ws';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';

export function Login() {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const savedToken = localStorage.getItem('api_token');
    if (savedToken) {
        setToken(savedToken);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    setLoading(true);
    setError('');

    try {
      await wsService.connect();
      // The API requires 'Login' request with token
      const res = await wsService.sendRequest('Login', { token });
      
      if (res.code === 200) {
        localStorage.setItem('api_token', token);
        navigate('/dashboard');
      } else {
        throw new Error(res.msg || 'Login failed');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to login. Ensure server is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center">
       <Card className="w-full max-w-md border-neutral-800 bg-neutral-900/50">
         <CardHeader>
           <CardTitle className="text-center text-xl">Device Manager Login</CardTitle>
         </CardHeader>
         <CardContent>
           <form onSubmit={handleLogin} className="space-y-6">
             <div className="space-y-2">
               <label htmlFor="token" className="text-sm font-medium text-neutral-400">Access Token</label>
               <Input 
                 id="token"
                 placeholder="Enter your API token"
                 value={token}
                 onChange={(e) => setToken(e.target.value)}
                 autoFocus
                 type="password"
               />
             </div>
             {error && (
                <div className="p-3 rounded-md bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
             )}
             <Button type="submit" className="w-full" disabled={loading}>
               {loading ? 'Connecting...' : 'Login'}
             </Button>
           </form>
         </CardContent>
       </Card>
    </div>
  );
}
