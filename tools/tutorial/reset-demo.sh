#!/bin/sh
# Fresh demo DB from the local test DB, then made-up activity on top.
cd "/c/Clixdot/Projects/E pro" && node -e '
const {Client}=require("pg");(async()=>{const c=new Client("postgresql://postgres:local@localhost:5433/postgres");await c.connect();
for (const d of ["epro","epro_demo"]) await c.query("select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()",[d]);
await c.query("drop database if exists epro_demo");await c.query("create database epro_demo template epro");await c.end()})()' &&
DATABASE_URL=postgresql://postgres:local@localhost:5433/epro_demo npx tsx --conditions=react-server "tools/tutorial/seed-demo.ts" 2>&1 | grep -v "^\s*$" | tail -2
