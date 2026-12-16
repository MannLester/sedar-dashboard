import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import {getAccess} from '@/lib/access';
import {mayAccess,landing} from '@/lib/permissions';
import {DocumentControl} from '@/components/document-control';
import {DashboardLoader} from '@/components/dashboard-loader';
async function Content(){const access=await getAccess();if(!access)redirect('/login');if(!mayAccess(access,'/document-control'))redirect(landing(access));return <DocumentControl/>;}
export default function Page(){return <Suspense fallback={<DashboardLoader/>}><Content/></Suspense>;}
