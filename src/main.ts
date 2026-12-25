import { mount } from 'svelte';
import { Router } from 'sv-router';
import './router.ts';
import './styles.css';

const target = document.getElementById('app');
if (!target) throw new Error('Puzzle Room is missing its mount element.');
mount(Router, { target });
