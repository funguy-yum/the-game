"use strict";

const size = 1000;
const authUrl = "https://wxsrcbrhukrceherwrdv.supabase.co/auth/v1";
const apikey = "sb_publishable_ztZqDKNWV7h7qMDG4_CypQ_axPMTCu1";
const rest = new URL("/rest/v1/", authUrl).href;

// Keep the login and gameplay controls hidden in embedded pages.
if (window.self === window.top) document.body.hidden = false;
